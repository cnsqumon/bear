# Data Model: 腾讯云 OCR 替换为 PaddleOCR

**Branch**: `004-paddleocr-migration` | **Date**: 2026-02-10

## Entities

### Invoice (existing, no structural change)

发票数据对象，在前端 state 中管理。本次迁移不改变其结构，仅改变 `invoiceContent` 和 `invoiceAmount` 的数据来源（从腾讯云 API → 本地 PaddleOCR）。

| Field | Type | Description | Source |
|-------|------|-------------|--------|
| id | string | 唯一标识符 (generateId()) | 前端生成 |
| filePath | string | PDF 文件绝对路径 | 用户选择 |
| fileName | string | 文件名 | 从 filePath 提取 |
| extension | string | 文件扩展名 (.pdf) | 固定值 |
| invoiceContent | string | 货物/服务名称 | **PaddleOCR 识别** (原: 腾讯云) |
| invoiceAmount | number \| null | 价税合计金额 | **PaddleOCR 识别** (原: 腾讯云) |
| reimbursementAmount | number \| null | 报销金额 | 分配算法计算 |

**Validation rules**:
- `invoiceContent`: 空字符串表示未识别或识别失败
- `invoiceAmount`: null 表示未识别或识别失败；识别成功时为正数
- OCR 识别状态通过 `invoiceContent === '' || invoiceAmount === null` 判断（与现有逻辑一致）

### OCR Result (bridge script output)

PaddleOCR bridge 脚本的 JSON 输出格式。

| Field | Type | Description |
|-------|------|-------------|
| invoiceContent | string \| null | 提取的货物/服务名称，多项用 `、` 连接；无法识别时为 null |
| invoiceAmount | number \| null | 提取的价税合计金额（数值）；无法识别时为 null |

**JSON schema**:
```json
{
  "invoiceContent": "办公用品、打印纸",
  "invoiceAmount": 1234.56
}
```

**Error case**:
```json
{
  "invoiceContent": null,
  "invoiceAmount": null
}
```

### User Config (modified)

用户配置数据，存储在 `app.getPath('userData')/user.config.json`。

#### Before (current)

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| provider | string | "tencent" | OCR 服务商 |
| secretId | string | "" | 腾讯云 SecretId |
| secretKey | string | "" | 腾讯云 SecretKey |
| autoOcr | boolean | false | 自动 OCR 开关 |
| name | string | "" | 用户姓名 |
| reimbursementTypes | string[] | [...ALL_TYPES] | 报销类型列表 |

#### After (migrated)

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| name | string | "" | 用户姓名 |
| reimbursementTypes | string[] | [...ALL_TYPES] | 报销类型列表 |

**Removed fields**: `provider`, `secretId`, `secretKey`, `autoOcr`

**Migration**: 无需数据迁移。`loadConfig()` 使用 `{ ...DEFAULT_CONFIG, ...config }` 合并，移除的字段自然被忽略。新 `DEFAULT_CONFIG` 不再包含 OCR 相关字段。

## State Transitions

### OCR Recognition Flow (per invoice)

```
[未识别] ──文件导入──→ [识别中] ──成功──→ [已识别]
                          │
                          └──失败──→ [识别失败(空结果)]
```

- **未识别**: `invoiceContent === '' && invoiceAmount === null`
- **识别中**: OCR 进程正在处理（UI 显示进度遮罩）
- **已识别**: `invoiceContent !== '' || invoiceAmount !== null`
- **识别失败**: 保持 `invoiceContent === '' && invoiceAmount === null`，不阻塞流程

### File Import + Auto OCR Flow

```
用户选择文件 → 创建 Invoice 对象 → 加入列表 → 筛选未识别发票 → 逐张调用 OCR → 更新结果
```

追加导入时，仅筛选 `invoiceContent === '' || invoiceAmount === null` 的发票执行 OCR。
