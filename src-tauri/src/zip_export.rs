use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use zip::write::FileOptions;
use zip::ZipWriter;

#[derive(Debug, Deserialize)]
pub struct ExportParams {
    #[serde(rename = "outputDir")]
    pub output_dir: String,
    pub invoices: Vec<ExportInvoice>,
    #[serde(rename = "totalInvoiceAmount")]
    pub total_invoice_amount: f64,
    #[serde(rename = "totalReimbursement")]
    pub total_reimbursement: f64,
    pub name: String,
    #[serde(rename = "reimbursementType")]
    pub reimbursement_type: String,
}

#[derive(Debug, Deserialize)]
pub struct ExportInvoice {
    #[serde(rename = "filePath")]
    pub file_path: String,
    #[serde(rename = "invoiceContent")]
    pub invoice_content: String,
    #[serde(rename = "invoiceAmount")]
    pub invoice_amount: f64,
    #[serde(rename = "reimbursementAmount")]
    pub reimbursement_amount: f64,
}

#[derive(Debug, Serialize)]
pub struct ExportResult {
    #[serde(rename = "zipFilePath")]
    pub zip_file_path: String,
    #[serde(rename = "zipFileName")]
    pub zip_file_name: String,
    #[serde(rename = "fileCount")]
    pub file_count: usize,
    pub success: bool,
}

fn sanitize_file_name(name: &str) -> String {
    let re_invalid = regex_lite::Regex::new(r#"[/\\:*?"<>|]"#).unwrap();
    let sanitized = re_invalid.replace_all(name, "_").to_string();

    let re_multi_underscore = regex_lite::Regex::new(r"_{2,}").unwrap();
    let sanitized = re_multi_underscore.replace_all(&sanitized, "_").to_string();

    let sanitized = sanitized.trim_matches(|c: char| c.is_whitespace() || c == '.').to_string();

    if sanitized.is_empty() {
        "unnamed".to_string()
    } else {
        sanitized
    }
}

fn format_amount(value: f64) -> String {
    if value.is_nan() {
        return "0".to_string();
    }
    let s = format!("{:.2}", value);
    let s = s.trim_end_matches('0');
    let s = s.trim_end_matches('.');
    if s.is_empty() {
        "0".to_string()
    } else {
        s.to_string()
    }
}

fn validate_directory(dir_path: &Path) -> Result<(), String> {
    if !dir_path.exists() {
        return Err("目录不存在".into());
    }
    if !dir_path.is_dir() {
        return Err("路径不是目录".into());
    }
    // Test writability by attempting to create a temp file
    let test_path = dir_path.join(".bear_write_test");
    match fs::write(&test_path, b"") {
        Ok(_) => {
            let _ = fs::remove_file(&test_path);
            Ok(())
        }
        Err(_) => Err("目录不可写".into()),
    }
}

fn resolve_conflict(dir: &Path, base_name: &str, ext: &str) -> PathBuf {
    let file_name = format!("{}{}", base_name, ext);
    let file_path = dir.join(&file_name);
    if !file_path.exists() {
        return file_path;
    }

    let mut counter = 1;
    loop {
        let file_name = format!("{}({}){}", base_name, counter, ext);
        let file_path = dir.join(&file_name);
        if !file_path.exists() {
            return file_path;
        }
        counter += 1;
    }
}

pub async fn export_zip(params: ExportParams) -> Result<ExportResult, String> {
    let output_dir = Path::new(&params.output_dir);
    validate_directory(output_dir)?;

    if params.invoices.is_empty() {
        return Err("没有可导出的发票".into());
    }

    for inv in &params.invoices {
        if inv.file_path.is_empty()
            || inv.invoice_content.is_empty()
            || inv.invoice_amount == 0.0
            || inv.reimbursement_amount == 0.0
        {
            return Err("发票信息不完整".into());
        }
        if !Path::new(&inv.file_path).exists() {
            return Err(format!("文件不存在: {}", inv.file_path));
        }
    }

    let sanitized_name = sanitize_file_name(&params.name);
    let total_equal =
        (params.total_invoice_amount - params.total_reimbursement).abs() < 0.001;
    let base_zip_name = if total_equal {
        format!(
            "{}-{}-{}",
            sanitized_name,
            params.reimbursement_type,
            format_amount(params.total_invoice_amount)
        )
    } else {
        format!(
            "{}-{}-{}（实报{}）",
            sanitized_name,
            params.reimbursement_type,
            format_amount(params.total_invoice_amount),
            format_amount(params.total_reimbursement)
        )
    };

    let zip_file_path = resolve_conflict(output_dir, &base_zip_name, ".zip");
    let zip_file_name = zip_file_path
        .file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .to_string();

    let file = fs::File::create(&zip_file_path)
        .map_err(|e| format!("创建 ZIP 文件失败: {}", e))?;
    let mut zip = ZipWriter::new(file);

    let options = FileOptions::<()>::default()
        .compression_method(zip::CompressionMethod::Deflated);

    for inv in &params.invoices {
        let sanitized_content = sanitize_file_name(&inv.invoice_content);
        let amount_equal =
            (inv.invoice_amount - inv.reimbursement_amount).abs() < 0.001;
        let internal_name = if amount_equal {
            format!(
                "{}-{}.pdf",
                sanitized_content,
                format_amount(inv.invoice_amount)
            )
        } else {
            format!(
                "{}-{}（实报{}）.pdf",
                sanitized_content,
                format_amount(inv.invoice_amount),
                format_amount(inv.reimbursement_amount)
            )
        };

        zip.start_file(&internal_name, options.clone())
            .map_err(|e| format!("写入 ZIP 条目失败: {}", e))?;

        let mut src_file = fs::File::open(&inv.file_path)
            .map_err(|e| format!("读取源文件失败: {}", e))?;
        let mut buffer = Vec::new();
        src_file
            .read_to_end(&mut buffer)
            .map_err(|e| format!("读取源文件失败: {}", e))?;
        zip.write_all(&buffer)
            .map_err(|e| format!("写入 ZIP 数据失败: {}", e))?;
    }

    zip.finish()
        .map_err(|e| format!("完成 ZIP 文件失败: {}", e))?;

    Ok(ExportResult {
        zip_file_path: zip_file_path.to_string_lossy().to_string(),
        zip_file_name,
        file_count: params.invoices.len(),
        success: true,
    })
}

#[derive(Debug, Deserialize)]
pub struct ForeignExportParams {
    #[serde(rename = "outputDir")]
    pub output_dir: String,
    pub invoices: Vec<ForeignExportInvoice>,
    #[serde(rename = "totalCny")]
    pub total_cny: f64,
    pub name: String,
}

#[derive(Debug, Deserialize)]
pub struct ForeignExportInvoice {
    #[serde(rename = "filePath")]
    pub file_path: String,
    #[serde(rename = "usdAmount")]
    pub usd_amount: f64,
    #[serde(rename = "cnyAmount")]
    pub cny_amount: f64,
}

pub async fn export_foreign_zip(params: ForeignExportParams) -> Result<ExportResult, String> {
    let output_dir = Path::new(&params.output_dir);
    validate_directory(output_dir)?;

    if params.invoices.is_empty() {
        return Err("没有可导出的账单".into());
    }

    for inv in &params.invoices {
        if inv.file_path.is_empty() || inv.usd_amount <= 0.0 || inv.cny_amount <= 0.0 {
            return Err("账单信息不完整".into());
        }
        if !Path::new(&inv.file_path).exists() {
            return Err(format!("文件不存在: {}", inv.file_path));
        }
    }

    let sanitized_name = sanitize_file_name(&params.name);
    let base_zip_name = format!(
        "{}-其他-{}",
        sanitized_name,
        format_amount(params.total_cny)
    );

    let zip_file_path = resolve_conflict(output_dir, &base_zip_name, ".zip");
    let zip_file_name = zip_file_path
        .file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .to_string();

    let file = fs::File::create(&zip_file_path)
        .map_err(|e| format!("创建 ZIP 文件失败: {}", e))?;
    let mut zip = ZipWriter::new(file);

    let options = FileOptions::<()>::default()
        .compression_method(zip::CompressionMethod::Deflated);

    let mut used_names: std::collections::HashSet<String> = std::collections::HashSet::new();

    for inv in &params.invoices {
        let base_name = format!(
            "AI服务费-{}（{}美元）",
            format_amount(inv.cny_amount),
            format_amount(inv.usd_amount)
        );
        let internal_name = if used_names.contains(&format!("{}.pdf", base_name)) {
            let mut counter = 1u32;
            loop {
                let candidate = format!("{}_{}.pdf", base_name, counter);
                if !used_names.contains(&candidate) {
                    break candidate;
                }
                counter += 1;
            }
        } else {
            format!("{}.pdf", base_name)
        };
        used_names.insert(internal_name.clone());

        zip.start_file(&internal_name, options.clone())
            .map_err(|e| format!("写入 ZIP 条目失败: {}", e))?;

        let mut src_file = fs::File::open(&inv.file_path)
            .map_err(|e| format!("读取源文件失败: {}", e))?;
        let mut buffer = Vec::new();
        src_file
            .read_to_end(&mut buffer)
            .map_err(|e| format!("读取源文件失败: {}", e))?;
        zip.write_all(&buffer)
            .map_err(|e| format!("写入 ZIP 数据失败: {}", e))?;
    }

    zip.finish()
        .map_err(|e| format!("完成 ZIP 文件失败: {}", e))?;

    Ok(ExportResult {
        zip_file_path: zip_file_path.to_string_lossy().to_string(),
        zip_file_name,
        file_count: params.invoices.len(),
        success: true,
    })
}
