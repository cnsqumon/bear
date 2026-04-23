#!/usr/bin/env python3
"""
PDF Text Extraction Bridge Script for Bear 报销助手

Accepts a PDF file path as CLI argument, uses pdfplumber
to extract invoice content (货物/服务名称) and amount (价税合计)
from text-based (electronic) PDF invoices. Outputs JSON to stdout.

Usage:
    python ocr_bridge.py /path/to/invoice.pdf       # single-file mode
    python ocr_bridge.py --service                   # long-running service mode

Service mode protocol:
    - Reads one file path per line from stdin
    - Writes one JSON object per line to stdout
    - Send "EXIT" to gracefully shut down
    - Each response includes an "ok" field for error handling

Exit codes:
    0 - Success (including extraction failure returning null)
    1 - File not found or unreadable
    2 - pdfplumber import failure
    3 - PDF parsing failure
"""

import json
import sys
import os
import re
import io

# Force UTF-8 output on Windows (default is GBK/cp936)
if sys.stdout.encoding != 'utf-8':
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
if sys.stderr.encoding != 'utf-8':
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8')
if hasattr(sys.stdin, 'buffer'):
    sys.stdin = io.TextIOWrapper(sys.stdin.buffer, encoding='utf-8')


def extract_text_from_pdf(pdf_path, service_mode=False):
    """Extract all text from all pages of a PDF using pdfplumber."""
    try:
        import pdfplumber
    except ImportError as e:
        if service_mode:
            raise RuntimeError(f"pdfplumber import error: {e}")
        print(f"pdfplumber import error: {e}", file=sys.stderr)
        sys.exit(2)

    try:
        with pdfplumber.open(pdf_path) as pdf:
            if not pdf.pages:
                return []
            texts = []
            for page in pdf.pages:
                page_text = page.extract_text()
                if page_text:
                    texts.append(page_text)
            return texts
    except Exception as e:
        if service_mode:
            raise RuntimeError(f"PDF parsing error: {e}")
        print(f"PDF parsing error: {e}", file=sys.stderr)
        sys.exit(3)


def clean_content_name(raw):
    """Clean invoice content name: remove *category* prefix, trim whitespace."""
    # e.g. "*餐饮服务*餐饮服务" -> "餐饮服务"
    # e.g. "*信息技术服务*技术服务费" -> "技术服务费"
    cleaned = re.sub(r"^\*[^*]*\*", "", raw).strip()
    return cleaned if cleaned else raw.strip()


def _extract_items_from_page(page_text):
    """Extract item names from a single page of invoice text."""
    items = []
    lines = page_text.split("\n")

    header_idx = None
    for i, line in enumerate(lines):
        if "项目名称" in line or "货物或应税劳务" in line or "服务名称" in line:
            header_idx = i
            break

    if header_idx is None:
        return items

    for j in range(header_idx + 1, len(lines)):
        line = lines[j].strip()
        if not line:
            continue
        # Stop at summary lines
        if re.match(r"^[小合]\s*计", line):
            break
        if "价税合计" in line:
            break
        # Extract the item name (项目名称) from the line.
        # Typical formats:
        #   "*餐饮服务*餐饮服务 次 1 108.91 108.91 1% 1.09"
        #   "*信息技术服务*技术服务费 项 1 1000.00 1000.00 6% 60.00"
        # Strategy: match the leading *category*name or Chinese text,
        # stop before unit/quantity/price columns (single char + digits pattern)
        match = re.match(r"^(\*[^*]*\*\S+|\S+)", line)
        if match:
            name = clean_content_name(match.group(1))
            if name and not re.match(r"^[\d.,，￥¥%\s]+$", name):
                items.append(name)

    return items


def extract_invoice_fields(page_texts):
    """Extract invoiceContent and invoiceAmount from per-page PDF texts."""
    if not page_texts:
        return None, None

    invoice_content = None
    invoice_amount = None

    # Collect item names from each page independently
    all_names = []
    for page_text in page_texts:
        all_names.extend(_extract_items_from_page(page_text))

    if all_names:
        seen = set()
        unique_names = []
        for n in all_names:
            if n not in seen:
                seen.add(n)
                unique_names.append(n)
        invoice_content = "、".join(unique_names)

    # Extract invoice amount (价税合计) from full concatenated text
    full_text = "\n".join(page_texts)
    lines = full_text.split("\n")

    amount_patterns = [
        r"价税合计[（(]小写[)）][：:\s]*[¥￥]?\s*([\d,，.]+)",
        r"价税合计[：:\s]*[¥￥]?\s*([\d,，.]+)",
        r"小写[）)][：:\s]*[¥￥]?\s*([\d,，.]+)",
    ]
    for pattern in amount_patterns:
        match = re.search(pattern, full_text)
        if match:
            amount_str = match.group(1).replace(",", "").replace("，", "")
            try:
                invoice_amount = float(amount_str)
                break
            except ValueError:
                continue

    # Fallback: look for amount near "价税合计" line
    if invoice_amount is None:
        for i, line in enumerate(lines):
            if "价税合计" in line:
                for j in range(max(0, i), min(i + 3, len(lines))):
                    nums = re.findall(r"[¥￥]\s*([\d,，]+\.\d{2})", lines[j])
                    if nums:
                        amount_str = nums[-1].replace(",", "").replace("，", "")
                        try:
                            invoice_amount = float(amount_str)
                            break
                        except ValueError:
                            continue
                    nums = re.findall(r"(\d[\d,，]*\.\d{2})", lines[j])
                    if nums:
                        amount_str = nums[-1].replace(",", "").replace("，", "")
                        try:
                            val = float(amount_str)
                            if val > 0:
                                invoice_amount = val
                                break
                        except ValueError:
                            continue
                break

    return invoice_content, invoice_amount


def extract_usd_amount(page_texts):
    """Extract USD amount from foreign bills (应付金额 / Amount due)."""
    if not page_texts:
        return None

    full_text = "\n".join(page_texts)

    # Same-line patterns: handle "应付 US$15.00", "应付金额 US$15.00", "Amount due $15.00"
    usd_patterns = [
        r"应付\S{0,4}\s+US\$\s*([\d,]+\.?\d*)",
        r"应付\S{0,4}US\$\s*([\d,]+\.?\d*)",
        r"Amount\s+due[:\s]+\$\s*([\d,]+\.?\d*)",
        r"Amount\s+Due[:\s]+\$\s*([\d,]+\.?\d*)",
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

    # Multi-line fallback: find US$ amount within 2 lines after "应付" or "Amount due"
    lines = full_text.split("\n")
    keywords = ["应付", "amount due", "amount_due", "total due"]
    for i, line in enumerate(lines):
        if any(kw in line.lower() for kw in keywords):
            search_text = "\n".join(lines[i:i + 3])
            match = re.search(r"US\$\s*([\d,]+\.?\d*)", search_text, re.IGNORECASE)
            if match:
                amount_str = match.group(1).replace(",", "")
                try:
                    val = float(amount_str)
                    if val > 0:
                        return val
                except ValueError:
                    continue

    return None


def extract_invoice_date(page_texts):
    """Extract invoice issue date from Chinese invoices.

    Returns string in 'YYYY-MM-DD' format, or None if not found.
    """
    if not page_texts:
        return None
    full_text = "\n".join(page_texts)

    # Primary: 开票日期： 2026年04月02日
    m = re.search(r"开票日期[：:\s]*(\d{4})年(\d{1,2})月(\d{1,2})日", full_text)
    if m:
        y, mo, d = m.group(1), m.group(2).zfill(2), m.group(3).zfill(2)
        return f"{y}-{mo}-{d}"

    # Fallback: 开票日期： 2026-04-02 or 2026/04/02
    m = re.search(r"开票日期[：:\s]*(\d{4})[-/](\d{1,2})[-/](\d{1,2})", full_text)
    if m:
        y, mo, d = m.group(1), m.group(2).zfill(2), m.group(3).zfill(2)
        return f"{y}-{mo}-{d}"

    return None


def process_single_file(pdf_path):
    """Process a single PDF file and return result dict."""
    if not os.path.isfile(pdf_path):
        return {"ok": False, "error": f"File not found: {pdf_path}"}
    if not os.access(pdf_path, os.R_OK):
        return {"ok": False, "error": f"File not readable: {pdf_path}"}

    try:
        page_texts = extract_text_from_pdf(pdf_path, service_mode=True)
        invoice_content, invoice_amount = extract_invoice_fields(page_texts)
        usd_amount = extract_usd_amount(page_texts)
        invoice_date = extract_invoice_date(page_texts)
        return {
            "ok": True,
            "invoiceContent": invoice_content,
            "invoiceAmount": invoice_amount,
            "usdAmount": usd_amount,
            "invoiceDate": invoice_date,
        }
    except Exception as e:
        return {"ok": False, "error": str(e)}


def run_service():
    """Long-running service mode: read file paths from stdin, write JSON to stdout."""
    # Pre-import pdfplumber once at startup
    try:
        import pdfplumber  # noqa: F401
    except ImportError as e:
        err = json.dumps({"ok": False, "error": f"pdfplumber import error: {e}"}, ensure_ascii=False)
        print(err, flush=True)
        sys.exit(2)

    # Signal ready
    print(json.dumps({"ok": True, "status": "ready"}), flush=True)

    for line in sys.stdin:
        pdf_path = line.strip()
        if not pdf_path:
            continue
        if pdf_path.upper() == "EXIT":
            break

        result = process_single_file(pdf_path)
        print(json.dumps(result, ensure_ascii=False), flush=True)


def main():
    if len(sys.argv) >= 2 and sys.argv[1] == "--service":
        run_service()
        sys.exit(0)

    if len(sys.argv) < 2:
        print("Usage: ocr_bridge.py <pdf_file_path>", file=sys.stderr)
        print("       ocr_bridge.py --service", file=sys.stderr)
        sys.exit(1)

    pdf_path = sys.argv[1]

    if not os.path.isfile(pdf_path):
        print(f"File not found: {pdf_path}", file=sys.stderr)
        sys.exit(1)

    if not os.access(pdf_path, os.R_OK):
        print(f"File not readable: {pdf_path}", file=sys.stderr)
        sys.exit(1)

    page_texts = extract_text_from_pdf(pdf_path)
    invoice_content, invoice_amount = extract_invoice_fields(page_texts)
    usd_amount = extract_usd_amount(page_texts)
    invoice_date = extract_invoice_date(page_texts)

    output = {
        "invoiceContent": invoice_content,
        "invoiceAmount": invoice_amount,
        "usdAmount": usd_amount,
        "invoiceDate": invoice_date,
    }
    print(json.dumps(output, ensure_ascii=False))
    sys.exit(0)


if __name__ == "__main__":
    main()
