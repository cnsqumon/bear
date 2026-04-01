# AI 境外账单报销 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增"AI境外账单"Tab，支持导入境外 PDF 账单、OCR 识别美元金额、手动填写人民币金额，打包成 ZIP。

**Architecture:** 复用现有 OCR 服务管道（cmd_ocr_recognize），扩展 OcrResult 新增 usdAmount 字段；新增独立 Tauri 命令 cmd_export_foreign_zip；前端新建 ForeignBillTab 组件，主页改为 Tabs 布局。

**Tech Stack:** Python (pdfplumber), Rust (Tauri 2, serde, zip), Next.js 14, React 18, Ant Design 5

---

## 文件变更清单

| 文件 | 类型 | 职责 |
|---|---|---|
| `scripts/ocr_bridge.py` | 修改 | 新增 `extract_usd_amount` 函数，返回值加 `usdAmount` |
| `src-tauri/src/ocr.rs` | 修改 | `OcrResult` 和 `OcrResponse` 加 `usd_amount` 字段 |
| `src-tauri/src/zip_export.rs` | 修改 | 新增 `ForeignExportParams`、`ForeignExportInvoice`、`export_foreign_zip` |
| `src-tauri/src/lib.rs` | 修改 | 新增 `cmd_export_foreign_zip`，注册到 invoke_handler |
| `src/lib/api.js` | 修改 | 新增 `exportForeignZip` |
| `src/components/ForeignBillTab.jsx` | 新建 | 境外账单完整 UI：选文件、OCR、表格、导出 |
| `src/app/page.js` | 修改 | 改为 Tabs 布局，普通发票内容不变 |

---

## Task 1: OCR bridge 提取美元金额

**Files:**
- Modify: `scripts/ocr_bridge.py`

- [ ] **Step 1: 在 `extract_invoice_fields` 后新增 `extract_usd_amount` 函数**

在 `scripts/ocr_bridge.py` 文件的 `extract_invoice_fields` 函数定义之后（约第 181 行之后），插入以下函数：

```python
def extract_usd_amount(page_texts):
    """Extract USD amount from foreign bills (应付金额 / Amount due)."""
    if not page_texts:
        return None

    full_text = "\n".join(page_texts)

    usd_patterns = [
        r"应付[金]?额\s+US\$\s*([\d,]+\.?\d*)",
        r"Amount\s+due\s+\$\s*([\d,]+\.?\d*)",
        r"\$\s*([\d,]+\.?\d*)\s+USD\b",
    ]

    for pattern in usd_patterns:
        match = re.search(pattern, full_text, re.IGNORECASE)
        if match:
            amount_str = match.group(1).replace(",", "")
            try:
                val = float(amount_str)
                if val > 0:
                    return val
            except ValueError:
                continue
    return None
```

- [ ] **Step 2: 在 `process_single_file` 中调用并返回 `usdAmount`**

找到 `process_single_file` 函数中的 return 语句（约第 192-198 行），将整个 try 块改为：

```python
    try:
        page_texts = extract_text_from_pdf(pdf_path, service_mode=True)
        invoice_content, invoice_amount = extract_invoice_fields(page_texts)
        usd_amount = extract_usd_amount(page_texts)
        return {
            "ok": True,
            "invoiceContent": invoice_content,
            "invoiceAmount": invoice_amount,
            "usdAmount": usd_amount,
        }
    except Exception as e:
        return {"ok": False, "error": str(e)}
```

- [ ] **Step 3: 手动验证（在 shell 中运行）**

```bash
cd /Users/huanghengkun/github/bear
.venv/bin/python scripts/ocr_bridge.py "/Users/huanghengkun/Documents/报销/202602/AI服务费-103.3（15美元）.pdf"
```

预期输出包含 `"usdAmount": 15.0`：
```json
{"invoiceContent": null, "invoiceAmount": null, "usdAmount": 15.0}
```

```bash
.venv/bin/python scripts/ocr_bridge.py "/Users/huanghengkun/Downloads/Invoice-WFWB0NWK-0016.pdf"
```

预期输出包含 `"usdAmount": 10.0`：
```json
{"invoiceContent": null, "invoiceAmount": null, "usdAmount": 10.0}
```

- [ ] **Step 4: Commit**

```bash
git add scripts/ocr_bridge.py
git commit -m "feat(ocr): extract usdAmount from foreign bills (应付金额 / Amount due)"
```

---

## Task 2: Rust OcrResult 新增 usd_amount 字段

**Files:**
- Modify: `src-tauri/src/ocr.rs`

- [ ] **Step 1: 扩展 `OcrResult` 结构体**

找到 `src-tauri/src/ocr.rs` 第 13-18 行的 `OcrResult`，替换为：

```rust
#[derive(Debug, Serialize, Deserialize)]
pub struct OcrResult {
    #[serde(rename = "invoiceContent")]
    pub invoice_content: Option<String>,
    #[serde(rename = "invoiceAmount")]
    pub invoice_amount: Option<f64>,
    #[serde(rename = "usdAmount")]
    pub usd_amount: Option<f64>,
}
```

- [ ] **Step 2: 扩展 `OcrResponse` 结构体**

找到第 20-28 行的 `OcrResponse`，替换为：

```rust
#[derive(Debug, Deserialize)]
struct OcrResponse {
    ok: Option<bool>,
    status: Option<String>,
    #[serde(rename = "invoiceContent")]
    invoice_content: Option<String>,
    #[serde(rename = "invoiceAmount")]
    invoice_amount: Option<f64>,
    #[serde(rename = "usdAmount")]
    usd_amount: Option<f64>,
}
```

- [ ] **Step 3: 在 `recognize` 方法中映射 `usd_amount`**

找到 `recognize` 方法内部 `serde_json::from_str::<OcrResponse>` 成功分支（约第 274-282 行），有两处构造 `OcrResult` 的代码，都要更新：

第一处（ok == false 时）：
```rust
                                if resp.ok == Some(false) {
                                    return Ok(OcrResult {
                                        invoice_content: None,
                                        invoice_amount: None,
                                        usd_amount: None,
                                    });
                                }
```

第二处（成功时）：
```rust
                                return Ok(OcrResult {
                                    invoice_content: resp.invoice_content,
                                    invoice_amount: resp.invoice_amount,
                                    usd_amount: resp.usd_amount,
                                });
```

- [ ] **Step 4: 编译验证**

```bash
cd /Users/huanghengkun/github/bear/src-tauri
cargo check
```

预期：无编译错误。

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/ocr.rs
git commit -m "feat(ocr): add usd_amount field to OcrResult"
```

---

## Task 3: Rust zip_export 新增境外导出逻辑

**Files:**
- Modify: `src-tauri/src/zip_export.rs`

- [ ] **Step 1: 在文件末尾新增数据结构和导出函数**

在 `src-tauri/src/zip_export.rs` 末尾（`export_zip` 函数结束后）追加：

```rust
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

    for inv in &params.invoices {
        let internal_name = format!(
            "AI服务费-{}（{}美元）.pdf",
            format_amount(inv.cny_amount),
            format_amount(inv.usd_amount)
        );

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
```

- [ ] **Step 2: 编译验证**

```bash
cd /Users/huanghengkun/github/bear/src-tauri
cargo check
```

预期：无编译错误。

- [ ] **Step 3: Commit**

```bash
git add src-tauri/src/zip_export.rs
git commit -m "feat(zip): add export_foreign_zip for AI foreign bills"
```

---

## Task 4: Rust lib.rs 注册新命令

**Files:**
- Modify: `src-tauri/src/lib.rs`

- [ ] **Step 1: 在 use 导入中加入新类型**

找到第 8 行：
```rust
use zip_export::{export_zip, ExportParams, ExportResult};
```
替换为：
```rust
use zip_export::{export_zip, export_foreign_zip, ExportParams, ForeignExportParams, ExportResult};
```

- [ ] **Step 2: 新增 `cmd_export_foreign_zip` 函数**

在 `cmd_export_zip` 函数定义之后（约第 90 行之后），插入：

```rust
#[tauri::command]
async fn cmd_export_foreign_zip(params: ForeignExportParams) -> CommandResult<ExportResult> {
    match export_foreign_zip(params).await {
        Ok(result) => CommandResult::ok(result),
        Err(e) => CommandResult::err(e),
    }
}
```

- [ ] **Step 3: 在 `invoke_handler` 中注册命令**

找到 `tauri::generate_handler![` 宏（约第 134 行），在列表末尾 `cmd_ocr_recognize,` 后加入：

```rust
            cmd_export_foreign_zip,
```

最终列表：
```rust
        .invoke_handler(tauri::generate_handler![
            cmd_select_files,
            cmd_select_directory,
            cmd_open_file,
            cmd_allocate,
            cmd_export_zip,
            cmd_export_foreign_zip,
            cmd_config_load,
            cmd_config_save,
            cmd_ocr_recognize,
        ])
```

- [ ] **Step 4: 编译验证**

```bash
cd /Users/huanghengkun/github/bear/src-tauri
cargo check
```

预期：无编译错误。

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/lib.rs
git commit -m "feat(tauri): register cmd_export_foreign_zip command"
```

---

## Task 5: api.js 新增 exportForeignZip

**Files:**
- Modify: `src/lib/api.js`

- [ ] **Step 1: 新增 `exportForeignZip` 方法**

找到 `src/lib/api.js`，在 `exportZip` 定义之后插入新方法，完整文件变为：

```js
import { invoke } from '@tauri-apps/api/core';

const api = {
  selectFiles: () => invoke('cmd_select_files'),
  selectDirectory: () => invoke('cmd_select_directory'),
  openFile: (filePath) => invoke('cmd_open_file', { filePath }),
  allocate: (params) =>
    invoke('cmd_allocate', {
      params: {
        targetAmount: params.targetAmount,
        invoices: params.invoices,
      },
    }),
  exportZip: (params) =>
    invoke('cmd_export_zip', {
      params: {
        outputDir: params.outputDir,
        invoices: params.invoices,
        totalInvoiceAmount: params.totalInvoiceAmount,
        totalReimbursement: params.totalReimbursement,
        name: params.name,
        reimbursementType: params.reimbursementType,
      },
    }),
  exportForeignZip: (params) =>
    invoke('cmd_export_foreign_zip', {
      params: {
        outputDir: params.outputDir,
        invoices: params.invoices,
        totalCny: params.totalCny,
        name: params.name,
      },
    }),
  ocrRecognize: (filePath) => invoke('cmd_ocr_recognize', { filePath }),
  loadConfig: () => invoke('cmd_config_load'),
  saveConfig: (config) => invoke('cmd_config_save', { config }),
};

export default api;
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/api.js
git commit -m "feat(api): add exportForeignZip"
```

---

## Task 6: 新建 ForeignBillTab.jsx

**Files:**
- Create: `src/components/ForeignBillTab.jsx`

- [ ] **Step 1: 创建组件文件**

创建 `src/components/ForeignBillTab.jsx`，内容如下：

```jsx
'use client';

import { useState, useRef, useCallback } from 'react';
import { Button, Table, InputNumber, Popconfirm, message } from 'antd';
import { FolderOpenOutlined, ClearOutlined, ExportOutlined, DeleteOutlined } from '@ant-design/icons';
import api from '../lib/api';
import { generateId } from '../lib/utils';

export default function ForeignBillTab() {
  const [bills, setBills] = useState([]);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrProgress, setOcrProgress] = useState({ current: 0, total: 0 });
  const [exporting, setExporting] = useState(false);
  const abortRef = useRef(false);

  const runAutoOcr = useCallback(async (allBills) => {
    const pending = allBills.filter((b) => b.usdAmount === null);
    if (pending.length === 0) return;

    setOcrLoading(true);
    setOcrProgress({ current: 0, total: pending.length });
    abortRef.current = false;

    let successCount = 0;
    let failCount = 0;
    const updated = [...allBills];

    for (let i = 0; i < pending.length; i++) {
      if (abortRef.current) break;
      setOcrProgress({ current: i + 1, total: pending.length });

      const bill = pending[i];
      try {
        const result = await api.ocrRecognize(bill.filePath);
        const idx = updated.findIndex((b) => b.id === bill.id);
        if (idx !== -1 && result.success && result.data?.usdAmount != null) {
          updated[idx] = { ...updated[idx], usdAmount: result.data.usdAmount };
          successCount++;
        } else {
          failCount++;
        }
      } catch {
        failCount++;
      }
    }

    setOcrLoading(false);
    setBills(updated);

    if (failCount === 0) {
      message.success(`识别完成：成功 ${successCount} 张`);
    } else {
      message.warning(`识别完成：成功 ${successCount} 张，失败 ${failCount} 张（请手动填写美元金额）`);
    }
  }, []);

  const handleSelectFiles = async () => {
    try {
      const filePaths = await api.selectFiles();
      if (!filePaths || filePaths.length === 0) return;

      const newBills = filePaths.map((filePath) => {
        const parts = filePath.split(/[/\\]/);
        const fileName = parts[parts.length - 1];
        return {
          id: generateId(),
          filePath,
          fileName,
          usdAmount: null,
          cnyAmount: null,
        };
      });

      const allBills = [...bills, ...newBills];
      setBills(allBills);
      message.success(`已添加 ${newBills.length} 个文件`);

      setTimeout(() => {
        runAutoOcr(allBills);
      }, 100);
    } catch (error) {
      message.error(`选择文件失败: ${error.message}`);
    }
  };

  const handleReset = () => {
    setBills([]);
  };

  const handleExport = async () => {
    if (bills.length === 0) {
      message.warning('请先添加账单文件');
      return;
    }

    const incomplete = bills.some(
      (b) => b.usdAmount == null || b.cnyAmount == null || b.usdAmount <= 0 || b.cnyAmount <= 0
    );
    if (incomplete) {
      message.warning('请确保所有账单的美元金额和人民币金额均已填写');
      return;
    }

    let config;
    try {
      const configResult = await api.loadConfig();
      if (!configResult.success || !configResult.data?.name?.trim()) {
        message.warning('请先前往设置页面配置姓名');
        return;
      }
      config = configResult.data;
    } catch {
      message.error('加载配置失败');
      return;
    }

    const dir = await api.selectDirectory();
    if (!dir) return;

    const totalCny = bills.reduce((s, b) => s + (b.cnyAmount || 0), 0);

    setExporting(true);
    try {
      const result = await api.exportForeignZip({
        outputDir: dir,
        invoices: bills.map((b) => ({
          filePath: b.filePath,
          usdAmount: b.usdAmount,
          cnyAmount: b.cnyAmount,
        })),
        totalCny,
        name: config.name.trim(),
      });

      if (result.success) {
        message.success(`导出成功: ${result.data.zipFileName}（${result.data.fileCount} 个文件）`);
      } else {
        message.error(result.error || '导出失败');
      }
    } catch (error) {
      message.error(`导出失败: ${error.message}`);
    } finally {
      setExporting(false);
    }
  };

  const handleFieldChange = (id, field, value) => {
    setBills((prev) => prev.map((b) => (b.id === id ? { ...b, [field]: value } : b)));
  };

  const totalCny = bills.reduce((s, b) => s + (b.cnyAmount || 0), 0);

  const columns = [
    {
      title: '文件名',
      dataIndex: 'fileName',
      key: 'fileName',
      ellipsis: true,
      render: (text, record) => (
        <a
          onClick={(e) => {
            e.preventDefault();
            api.openFile(record.filePath);
          }}
          title={record.filePath}
        >
          {text}
        </a>
      ),
    },
    {
      title: '美元金额（$）',
      dataIndex: 'usdAmount',
      key: 'usdAmount',
      width: 170,
      render: (value, record) => (
        <InputNumber
          value={value}
          placeholder="0.00"
          min={0.01}
          precision={2}
          style={{
            width: '100%',
            borderColor: value == null ? '#ff4d4f' : undefined,
          }}
          status={value == null ? 'error' : ''}
          onChange={(v) => handleFieldChange(record.id, 'usdAmount', v)}
          addonAfter="$"
        />
      ),
    },
    {
      title: '人民币金额（¥）',
      dataIndex: 'cnyAmount',
      key: 'cnyAmount',
      width: 170,
      render: (value, record) => (
        <InputNumber
          value={value}
          placeholder="0.00"
          min={0.01}
          precision={2}
          style={{ width: '100%' }}
          onChange={(v) => handleFieldChange(record.id, 'cnyAmount', v)}
          addonAfter="元"
        />
      ),
    },
    {
      title: '操作',
      key: 'action',
      width: 80,
      render: (_, record) => (
        <Popconfirm
          title="确定删除此账单？"
          onConfirm={() => setBills((prev) => prev.filter((b) => b.id !== record.id))}
          okText="确定"
          cancelText="取消"
        >
          <Button type="text" danger icon={<DeleteOutlined />} size="small" />
        </Popconfirm>
      ),
    },
  ];

  return (
    <div>
      <div className="flex gap-2 mb-4">
        <Button
          type="primary"
          icon={<FolderOpenOutlined />}
          onClick={handleSelectFiles}
        >
          选择文件
        </Button>
        <Popconfirm
          title="确定清空所有账单数据？"
          onConfirm={handleReset}
          okText="确定"
          cancelText="取消"
          disabled={bills.length === 0}
        >
          <Button icon={<ClearOutlined />} danger disabled={bills.length === 0}>
            重置
          </Button>
        </Popconfirm>
      </div>

      <div className="bg-white rounded-lg shadow-sm p-4 mb-4">
        <Table
          columns={columns}
          dataSource={bills}
          rowKey="id"
          pagination={false}
          scroll={{ y: 400 }}
          size="middle"
          locale={{ emptyText: '请点击上方按钮选择账单 PDF 文件' }}
        />
      </div>

      <div
        className="flex items-center justify-between py-3 px-4 bg-white rounded"
        style={{ borderTop: '1px solid #f0f0f0' }}
      >
        <span>
          合计人民币：<strong>{totalCny.toFixed(2)}</strong> 元
        </span>
        <Button
          type="primary"
          icon={<ExportOutlined />}
          onClick={handleExport}
          loading={exporting}
          disabled={bills.length === 0}
          style={{ backgroundColor: '#52c41a', borderColor: '#52c41a' }}
        >
          确认导出
        </Button>
      </div>

      {ocrLoading && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.45)',
            zIndex: 9999,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: 8,
              padding: '32px 48px',
              textAlign: 'center',
              boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            }}
          >
            <div className="ant-spin ant-spin-lg ant-spin-spinning" style={{ marginBottom: 16 }}>
              <span className="ant-spin-dot ant-spin-dot-spin">
                <i className="ant-spin-dot-item"></i>
                <i className="ant-spin-dot-item"></i>
                <i className="ant-spin-dot-item"></i>
                <i className="ant-spin-dot-item"></i>
              </span>
            </div>
            <div style={{ fontSize: 16, color: '#333' }}>
              正在识别第 {ocrProgress.current}/{ocrProgress.total} 张...
            </div>
            <div style={{ fontSize: 13, color: '#999', marginTop: 8 }}>
              请勿进行其他操作
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/components/ForeignBillTab.jsx
git commit -m "feat(ui): add ForeignBillTab component for AI foreign bills"
```

---

## Task 7: page.js 改为 Tabs 布局

**Files:**
- Modify: `src/app/page.js`

- [ ] **Step 1: 用以下内容完整替换 `src/app/page.js`**

```jsx
'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { Button, Typography, Popconfirm, Modal, Input, message, Tabs } from 'antd';
import { SettingOutlined, FolderOpenOutlined, ClearOutlined, EditOutlined } from '@ant-design/icons';
import SettingsPage from '../components/SettingsPage';
import InvoiceTable from '../components/InvoiceTable';
import SummaryBar from '../components/SummaryBar';
import AllocationPanel from '../components/AllocationPanel';
import ForeignBillTab from '../components/ForeignBillTab';
import { generateId } from '../lib/utils';
import api from '../lib/api';

const { Title } = Typography;

export default function Home() {
  const [invoices, setInvoices] = useState([]);
  const [currentPage, setCurrentPage] = useState('main');
  const [allocationKey, setAllocationKey] = useState(0);
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [batchEditOpen, setBatchEditOpen] = useState(false);
  const [batchEditValue, setBatchEditValue] = useState('');
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrProgress, setOcrProgress] = useState({ current: 0, total: 0 });
  const abortRef = useRef(false);

  const handleReset = () => {
    setInvoices([]);
    setSelectedRowKeys([]);
    setAllocationKey((k) => k + 1);
  };

  const runAutoOcr = useCallback(async (allInvoices) => {
    const pending = allInvoices.filter(
      (inv) => inv.invoiceContent === '' && inv.invoiceAmount === null
    );
    if (pending.length === 0) return;

    setOcrLoading(true);
    setOcrProgress({ current: 0, total: pending.length });
    abortRef.current = false;

    let successCount = 0;
    let failCount = 0;
    const updatedInvoices = [...allInvoices];

    for (let i = 0; i < pending.length; i++) {
      if (abortRef.current) break;

      setOcrProgress({ current: i + 1, total: pending.length });

      const inv = pending[i];
      try {
        const result = await api.ocrRecognize(inv.filePath);
        if (result.success && result.data) {
          const idx = updatedInvoices.findIndex((item) => item.id === inv.id);
          if (idx !== -1) {
            if (updatedInvoices[idx].invoiceContent === '' && result.data.invoiceContent) {
              updatedInvoices[idx] = { ...updatedInvoices[idx], invoiceContent: result.data.invoiceContent };
            }
            if (updatedInvoices[idx].invoiceAmount === null && result.data.invoiceAmount !== null) {
              updatedInvoices[idx] = { ...updatedInvoices[idx], invoiceAmount: result.data.invoiceAmount };
            }
          }
          successCount++;
        } else {
          failCount++;
        }
      } catch (error) {
        failCount++;
      }
    }

    setOcrLoading(false);
    setInvoices(updatedInvoices);

    if (failCount === 0) {
      message.success(`识别完成：成功 ${successCount} 张`);
    } else {
      message.warning(`识别完成：成功 ${successCount} 张，失败 ${failCount} 张`);
    }
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current = true;
    };
  }, []);

  const handleBatchEdit = () => {
    setBatchEditValue('');
    setBatchEditOpen(true);
  };

  const handleBatchEditConfirm = () => {
    if (!batchEditValue.trim()) {
      message.warning('请输入开票内容');
      return;
    }
    setInvoices((prev) =>
      prev.map((inv) =>
        selectedRowKeys.includes(inv.id)
          ? { ...inv, invoiceContent: batchEditValue.trim() }
          : inv
      )
    );
    setSelectedRowKeys([]);
    setBatchEditOpen(false);
    message.success(`已更新 ${selectedRowKeys.length} 张发票的开票内容`);
  };

  const handleSelectFiles = async () => {
    try {
      const filePaths = await api.selectFiles();
      if (!filePaths || filePaths.length === 0) return;

      const newInvoices = filePaths.map((filePath) => {
        const parts = filePath.split(/[/\\]/);
        const fileName = parts[parts.length - 1];
        return {
          id: generateId(),
          filePath,
          fileName,
          extension: '.pdf',
          invoiceContent: '',
          invoiceAmount: null,
          reimbursementAmount: null,
        };
      });

      const allInvoices = [...invoices, ...newInvoices];
      setInvoices(allInvoices);
      message.success(`已添加 ${newInvoices.length} 个文件`);

      setTimeout(() => {
        runAutoOcr(allInvoices);
      }, 100);
    } catch (error) {
      message.error(`选择文件失败: ${error.message}`);
    }
  };

  const handleOpenFile = async (filePath) => {
    try {
      await api.openFile(filePath);
    } catch (error) {
      message.error(`打开文件失败: ${error.message}`);
    }
  };

  const handleAllocationComplete = (allocations) => {
    setInvoices((prev) =>
      prev.map((inv) => {
        const alloc = allocations.find((a) => a.invoiceId === inv.id);
        if (alloc) {
          return { ...inv, reimbursementAmount: alloc.reimbursementAmount };
        }
        return inv;
      })
    );
  };

  if (currentPage === 'settings') {
    return <SettingsPage onBack={() => setCurrentPage('main')} />;
  }

  const normalInvoiceTab = (
    <div>
      <div className="flex gap-2 mb-4">
        <Button
          type="primary"
          icon={<FolderOpenOutlined />}
          onClick={handleSelectFiles}
        >
          选择文件
        </Button>
        <Button
          icon={<EditOutlined />}
          onClick={handleBatchEdit}
          disabled={selectedRowKeys.length === 0}
        >
          批量修改开票内容
        </Button>
        <Popconfirm
          title="确定清空所有发票数据？"
          onConfirm={handleReset}
          okText="确定"
          cancelText="取消"
          disabled={invoices.length === 0}
        >
          <Button icon={<ClearOutlined />} danger disabled={invoices.length === 0}>
            重置
          </Button>
        </Popconfirm>
      </div>

      <div className="bg-white rounded-lg shadow-sm p-4 mb-4">
        <InvoiceTable
          invoices={invoices}
          onChange={setInvoices}
          onOpenFile={handleOpenFile}
          onDelete={(id) => {
            setInvoices((prev) => prev.filter((inv) => inv.id !== id));
            setSelectedRowKeys((prev) => prev.filter((key) => key !== id));
          }}
          selectedRowKeys={selectedRowKeys}
          onSelectionChange={setSelectedRowKeys}
        />
      </div>

      <div className="flex flex-col gap-2">
        <SummaryBar invoices={invoices} />
        <AllocationPanel
          key={allocationKey}
          invoices={invoices}
          onAllocationComplete={handleAllocationComplete}
        />
      </div>

      <Modal
        title="批量修改开票内容"
        open={batchEditOpen}
        onOk={handleBatchEditConfirm}
        onCancel={() => setBatchEditOpen(false)}
        okText="确定"
        cancelText="取消"
      >
        <p style={{ marginBottom: 8 }}>将选中的 {selectedRowKeys.length} 张发票的开票内容统一修改为：</p>
        <Input
          value={batchEditValue}
          onChange={(e) => setBatchEditValue(e.target.value)}
          placeholder="请输入开票内容"
        />
      </Modal>

      {ocrLoading && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.45)',
            zIndex: 9999,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: 8,
              padding: '32px 48px',
              textAlign: 'center',
              boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            }}
          >
            <div className="ant-spin ant-spin-lg ant-spin-spinning" style={{ marginBottom: 16 }}>
              <span className="ant-spin-dot ant-spin-dot-spin">
                <i className="ant-spin-dot-item"></i>
                <i className="ant-spin-dot-item"></i>
                <i className="ant-spin-dot-item"></i>
                <i className="ant-spin-dot-item"></i>
              </span>
            </div>
            <div style={{ fontSize: 16, color: '#333' }}>
              正在识别第 {ocrProgress.current}/{ocrProgress.total} 张...
            </div>
            <div style={{ fontSize: 13, color: '#999', marginTop: 8 }}>
              请勿进行其他操作
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const tabItems = [
    {
      key: 'normal',
      label: '普通发票',
      children: normalInvoiceTab,
    },
    {
      key: 'foreign',
      label: 'AI境外账单',
      children: <ForeignBillTab />,
    },
  ];

  return (
    <div className="min-h-screen p-6" style={{ backgroundColor: '#f5f5f5' }}>
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-4">
          <Title level={3} style={{ margin: 0 }}>
            报销助手
          </Title>
          <Button
            icon={<SettingOutlined />}
            onClick={() => setCurrentPage('settings')}
          >
            设置
          </Button>
        </div>
        <Tabs defaultActiveKey="normal" items={tabItems} />
      </div>
    </div>
  );
}
```

- [ ] **Step 2: 启动开发服务器验证**

```bash
cd /Users/huanghengkun/github/bear
npm run tauri:dev
```

验证清单：
- [ ] 主页顶部显示"普通发票"和"AI境外账单"两个 Tab
- [ ] "普通发票" Tab：选择文件、批量修改、重置按钮正常显示，功能与之前一致
- [ ] "AI境外账单" Tab：选择文件、重置按钮正常显示
- [ ] 在"AI境外账单" Tab 导入一张境外 PDF，OCR 自动识别美元金额并填入表格
- [ ] OCR 识别失败时，美元金额栏显示红色边框，可手动输入
- [ ] 填写所有人民币金额后，底部合计金额实时更新
- [ ] 点击"确认导出"，选择目录后生成 ZIP，文件名格式为 `{name}-其他-{totalCny}.zip`
- [ ] ZIP 内文件名格式为 `AI服务费-{cny}（{usd}美元）.pdf`
- [ ] 设置按钮仍在右上角，点击跳转设置页面

- [ ] **Step 3: Commit**

```bash
git add src/app/page.js
git commit -m "feat(ui): convert main page to Tabs, add AI境外账单 tab"
```
