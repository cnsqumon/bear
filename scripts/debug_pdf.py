#!/usr/bin/env python3
"""Debug script: print all text extracted from a PDF invoice."""
import sys
import pdfplumber

if len(sys.argv) < 2:
    print("Usage: python debug_pdf.py <pdf_path>")
    sys.exit(1)

with pdfplumber.open(sys.argv[1]) as pdf:
    page = pdf.pages[0]
    text = page.extract_text()
    print("=== EXTRACTED TEXT ===")
    print(text)
    print("=== END ===")
    print()
    print("=== LINE BY LINE ===")
    if text:
        for i, line in enumerate(text.split("\n")):
            print(f"[{i:3d}] {line}")
