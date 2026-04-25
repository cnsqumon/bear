use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, Command};
use tokio::sync::Mutex;
use tokio::time::{timeout, Duration};

const OCR_TIMEOUT_MS: u64 = 60000;
const OCR_START_RETRIES: u32 = 3;

#[derive(Debug, Serialize, Deserialize)]
pub struct OcrResult {
    #[serde(rename = "invoiceContent")]
    pub invoice_content: Option<String>,
    #[serde(rename = "invoiceCategory")]
    pub invoice_category: Option<String>,
    #[serde(rename = "invoiceAmount")]
    pub invoice_amount: Option<f64>,
    #[serde(rename = "usdAmount")]
    pub usd_amount: Option<f64>,
    #[serde(rename = "invoiceDate")]
    pub invoice_date: Option<String>,
}

#[derive(Debug, Deserialize)]
struct OcrResponse {
    ok: Option<bool>,
    status: Option<String>,
    #[serde(rename = "invoiceContent")]
    invoice_content: Option<String>,
    #[serde(rename = "invoiceCategory")]
    invoice_category: Option<String>,
    #[serde(rename = "invoiceAmount")]
    invoice_amount: Option<f64>,
    #[serde(rename = "usdAmount")]
    usd_amount: Option<f64>,
    #[serde(rename = "invoiceDate")]
    invoice_date: Option<String>,
}

struct ServiceInner {
    child: Child,
    stdin: tokio::process::ChildStdin,
    reader: BufReader<tokio::process::ChildStdout>,
    ready: bool,
}

#[derive(Clone)]
pub struct OcrState {
    inner: Arc<Mutex<Option<ServiceInner>>>,
}

impl OcrState {
    pub fn new() -> Self {
        Self {
            inner: Arc::new(Mutex::new(None)),
        }
    }

    fn get_ocr_bridge_path(app: &tauri::AppHandle) -> Option<PathBuf> {
        use tauri::Manager;

        // In production, look for bundled resource
        // Tauri bundles resources under <resource_dir>/resources/
        if let Ok(resource_dir) = app.path().resource_dir() {
            let exe_name = if cfg!(windows) {
                "ocr_bridge.exe"
            } else {
                "ocr_bridge"
            };
            // Try <resource_dir>/resources/<exe_name> first (Tauri bundle layout)
            let bundled = resource_dir.join("resources").join(exe_name);
            if bundled.exists() {
                return Some(bundled);
            }
            // Fallback: <resource_dir>/<exe_name>
            let bundled = resource_dir.join(exe_name);
            if bundled.exists() {
                return Some(bundled);
            }
        }

        // Dev mode: use the Python script
        // CWD may be project root or src-tauri/, try both
        if let Ok(cwd) = std::env::current_dir() {
            for base in [cwd.clone(), cwd.join("..")].iter() {
                let script = base.join("scripts").join("ocr_bridge.py");
                if script.exists() {
                    return Some(std::fs::canonicalize(&script).unwrap_or(script));
                }
            }
        }

        None
    }

    fn get_ocr_command(bridge_path: &Path) -> (String, Vec<String>) {
        let path_str = bridge_path.to_string_lossy().to_string();

        // If it's a .py file, use Python
        if path_str.ends_with(".py") {
            // Try .venv Python first, checking both CWD and parent (project root)
            let venv_bin = if cfg!(windows) { "Scripts" } else { "bin" };
            let venv_exe = if cfg!(windows) { "python.exe" } else { "python3" };

            if let Ok(cwd) = std::env::current_dir() {
                for base in [cwd.clone(), cwd.join("..")].iter() {
                    let venv_python = base.join(".venv").join(venv_bin).join(venv_exe);
                    if venv_python.exists() {
                        // Use absolute path but do NOT canonicalize —
                        // canonicalize resolves symlinks to the system Python
                        // which doesn't have pdfplumber installed.
                        let abs = if venv_python.is_absolute() {
                            venv_python
                        } else {
                            std::env::current_dir()
                                .map(|c| c.join(&venv_python))
                                .unwrap_or(venv_python)
                        };
                        return (
                            abs.to_string_lossy().to_string(),
                            vec![path_str, "--service".to_string()],
                        );
                    }
                }
            }

            return ("python3".to_string(), vec![path_str, "--service".to_string()]);
        }

        // Compiled executable
        (path_str, vec!["--service".to_string()])
    }

    pub async fn start_service(&self, app: &tauri::AppHandle) {
        let mut guard = self.inner.lock().await;
        if guard.is_some() {
            return;
        }

        let bridge_path = match Self::get_ocr_bridge_path(app) {
            Some(p) => p,
            None => {
                eprintln!("[OCR] Bridge not found");
                return;
            }
        };

        let (command, args) = Self::get_ocr_command(&bridge_path);

        for attempt in 1..=OCR_START_RETRIES {
            eprintln!("[OCR] Starting service (attempt {}/{}): {} {}", attempt, OCR_START_RETRIES, command, args.join(" "));

            let mut child = match Command::new(&command)
                .args(&args)
                .stdin(std::process::Stdio::piped())
                .stdout(std::process::Stdio::piped())
                .stderr(std::process::Stdio::piped())
                .env("PYTHONIOENCODING", "utf-8")
                .spawn()
            {
                Ok(c) => c,
                Err(e) => {
                    eprintln!("[OCR] Failed to start service: {}", e);
                    if attempt < OCR_START_RETRIES {
                        tokio::time::sleep(Duration::from_secs(2)).await;
                        continue;
                    }
                    return;
                }
            };

            let stdin = child.stdin.take().expect("Failed to get stdin");
            let stdout = child.stdout.take().expect("Failed to get stdout");
            let stderr = child.stderr.take().expect("Failed to get stderr");

            // Spawn stderr reader
            tokio::spawn(async move {
                let mut reader = BufReader::new(stderr);
                let mut line = String::new();
                loop {
                    line.clear();
                    match reader.read_line(&mut line).await {
                        Ok(0) => break,
                        Ok(_) => eprintln!("[OCR stderr] {}", line.trim()),
                        Err(_) => break,
                    }
                }
            });

            let reader = BufReader::new(stdout);
            let mut service = ServiceInner {
                child,
                stdin,
                reader,
                ready: false,
            };

            // Wait for ready signal
            let wait_result = timeout(Duration::from_millis(OCR_TIMEOUT_MS), async {
                let mut line = String::new();
                loop {
                    line.clear();
                    match service.reader.read_line(&mut line).await {
                        Ok(0) => return false,
                        Ok(_) => {
                            if let Ok(resp) = serde_json::from_str::<OcrResponse>(line.trim()) {
                                if resp.status.as_deref() == Some("ready") {
                                    return true;
                                }
                            }
                            eprintln!("[OCR stdout] {}", line.trim());
                        }
                        Err(_) => return false,
                    }
                }
            })
            .await;

            match wait_result {
                Ok(true) => {
                    eprintln!("[OCR] Service ready");
                    service.ready = true;
                    *guard = Some(service);
                    return;
                }
                _ => {
                    eprintln!("[OCR] Service failed to become ready (attempt {})", attempt);
                    let _ = service.child.kill().await;
                    if attempt < OCR_START_RETRIES {
                        tokio::time::sleep(Duration::from_secs(2)).await;
                    }
                }
            }
        }

        eprintln!("[OCR] Service failed after {} attempts", OCR_START_RETRIES);
    }

    pub async fn stop_service(&self) {
        let mut guard = self.inner.lock().await;
        if let Some(mut service) = guard.take() {
            let _ = service.stdin.write_all(b"EXIT\n").await;
            let _ = service.stdin.shutdown().await;
            let _ = service.child.kill().await;
        }
    }

    pub async fn recognize(&self, file_path: &str) -> Result<OcrResult, String> {
        if !std::path::Path::new(file_path).exists() {
            return Err(format!("文件读取失败: {}", file_path));
        }

        let mut guard = self.inner.lock().await;
        let service = guard.as_mut().ok_or("OCR 服务未启动")?;

        if !service.ready {
            return Err("OCR 服务未就绪".into());
        }

        // Send file path
        let msg = format!("{}\n", file_path);
        service
            .stdin
            .write_all(msg.as_bytes())
            .await
            .map_err(|e| format!("OCR 请求发送失败: {}", e))?;
        service
            .stdin
            .flush()
            .await
            .map_err(|e| format!("OCR 请求发送失败: {}", e))?;

        // Read response with timeout
        let result = timeout(Duration::from_millis(OCR_TIMEOUT_MS), async {
            let mut line = String::new();
            loop {
                line.clear();
                match service.reader.read_line(&mut line).await {
                    Ok(0) => return Err("OCR 服务进程意外退出".to_string()),
                    Ok(_) => {
                        let trimmed = line.trim();
                        match serde_json::from_str::<OcrResponse>(trimmed) {
                            Ok(resp) => {
                                if resp.ok == Some(false) {
                                    return Ok(OcrResult {
                                        invoice_content: None,
                                        invoice_category: None,
                                        invoice_amount: None,
                                        usd_amount: None,
                                        invoice_date: None,
                                    });
                                }
                                return Ok(OcrResult {
                                    invoice_content: resp.invoice_content,
                                    invoice_category: resp.invoice_category,
                                    invoice_amount: resp.invoice_amount,
                                    usd_amount: resp.usd_amount,
                                    invoice_date: resp.invoice_date,
                                });
                            }
                            Err(_) => {
                                eprintln!("[OCR stdout] {}", trimmed);
                                continue;
                            }
                        }
                    }
                    Err(e) => return Err(format!("OCR 读取响应失败: {}", e)),
                }
            }
        })
        .await;

        match result {
            Ok(inner) => inner,
            Err(_) => Err("OCR 识别超时".into()),
        }
    }
}
