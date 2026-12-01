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
import unicodedata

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
    """Remove *category* prefix, return (category, item_name)."""
    # e.g. "*餐饮服务*餐饮费" -> ("餐饮服务", "餐饮费")
    # e.g. "*信息技术服务*技术服务费" -> ("信息技术服务", "技术服务费")
    # e.g. "餐饮费" (no prefix) -> (None, "餐饮费")
    m = re.match(r"^\*([^*]*)\*(.+)$", raw.strip())
    if m:
        category = m.group(1).strip()
        name = m.group(2).strip()
        return (category if category else None, name if name else raw.strip())
    return (None, raw.strip())


def _extract_items_from_page(page_text):
    """Extract (category, name) tuples from a single page of invoice text."""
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
        #   "*餐饮服务*餐饮费 次 1 595.05 595.05 1% 5.95"
        #   "*信息技术服务*技术服务费 项 1 1000.00 1000.00 6% 60.00"
        match = re.match(r"^(\*[^*]*\*\S+|\S+)", line)
        if match:
            category, name = clean_content_name(match.group(1))
            if name and not re.match(r"^[\d.,，￥¥%\s]+$", name):
                items.append((category, name))

    return items


def extract_invoice_fields(page_texts):
    """Extract invoiceContent, invoiceCategory and invoiceAmount from per-page PDF texts."""
    if not page_texts:
        return None, None, None

    invoice_content = None
    invoice_category = None
    invoice_amount = None

    # Collect (category, name) pairs from each page independently
    all_items = []
    for page_text in page_texts:
        all_items.extend(_extract_items_from_page(page_text))

    if all_items:
        seen_names = set()
        seen_cats = set()
        unique_names = []
        unique_cats = []
        for cat, name in all_items:
            if name not in seen_names:
                seen_names.add(name)
                unique_names.append(name)
            if cat and cat not in seen_cats:
                seen_cats.add(cat)
                unique_cats.append(cat)
        invoice_content = "、".join(unique_names)
        invoice_category = "、".join(unique_cats) if unique_cats else None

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

    return invoice_content, invoice_amount, invoice_category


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
    # Normalize Kangxi radical variants (e.g. ⽉ U+2F46 → 月) so regexes match consistently
    full_text = unicodedata.normalize('NFKC', "\n".join(page_texts))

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


def _extract_seller_name(text):
    text = re.split(r"^备注(?::|$)", text, maxsplit=1, flags=re.M)[0]
    # Some PDFs put both names on the same line, with the seller on the right.
    seller = re.search(r"^(?:销(?:售方(?:信息)?)?|销货单位):?\n?名称:([^\n;]+)", text, re.M)
    if not seller:
        seller = re.search(r"^(?:(?:购(?:买方(?:信息)?)?|购货单位):?)?名称:[^\n;]*?名称:([^\n;]+)", text, re.M)
    if not seller:
        return None
    return re.split(
        r"(?:统一社会信用代码(?:/纳税人识别号)?|纳税人识别号|(?:销售方)?地址(?:、电话)?|开户行及账号|备注):",
        seller[1], maxsplit=1,
    )[0] or None


def extract_invoice_identity(page_texts):
    """Identify invoice type and whether the issuer is in Hangzhou; None means unknown."""
    if not page_texts:
        return None, None

    text = re.sub(r"[^\S\n]+", "", unicodedata.normalize("NFKC", page_texts[0]))
    header = re.split(r"购买方|购货单位|销售方|项目名称|货物或应税劳务|服务名称", text, maxsplit=1)[0]
    title = re.search(r"电子发票\(([^()\n]+)\)|增值税(?:电子)?(普通|专用)发票", header)
    if not title:
        return None, None
    kind = title[1].removeprefix("增值税") if title[1] else title[2] + "发票"
    invoice_type = {"普通发票": "ordinary", "专用发票": "special"}.get(kind, "other")

    parties = re.split(r"\n(?:项目名称|货物或应税劳务|服务名称|价税合计)", text, maxsplit=1)[0]
    seller_name = _extract_seller_name(parties)
    if not seller_name and title[2]:
        # Some legacy VAT invoices put the seller's details below the totals.
        seller_name = _extract_seller_name(text.partition("价税合计")[2])
    return invoice_type, True if seller_name and "杭州" in seller_name else None


def extract_pdf_fields(page_texts):
    invoice_content, invoice_amount, invoice_category = extract_invoice_fields(page_texts)
    invoice_type, issued_in_hangzhou = extract_invoice_identity(page_texts)
    return {
        "invoiceContent": invoice_content,
        "invoiceCategory": invoice_category,
        "invoiceAmount": invoice_amount,
        "usdAmount": extract_usd_amount(page_texts),
        "invoiceDate": extract_invoice_date(page_texts),
        "invoiceType": invoice_type,
        "issuedInHangzhou": issued_in_hangzhou,
    }


def process_single_file(pdf_path):
    """Process a single PDF file and return result dict."""
    if not os.path.isfile(pdf_path):
        return {"ok": False, "error": f"File not found: {pdf_path}"}
    if not os.access(pdf_path, os.R_OK):
        return {"ok": False, "error": f"File not readable: {pdf_path}"}

    try:
        return {"ok": True, **extract_pdf_fields(extract_text_from_pdf(pdf_path, service_mode=True))}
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

    print(json.dumps(extract_pdf_fields(extract_text_from_pdf(pdf_path)), ensure_ascii=False))
    sys.exit(0)


if __name__ == "__main__":
    main()
