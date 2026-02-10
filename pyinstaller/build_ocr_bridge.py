#!/usr/bin/env python3
"""
Build script for packaging ocr_bridge.py with PyInstaller.

Usage:
    python pyinstaller/build_ocr_bridge.py

This script runs PyInstaller to create a standalone executable
from scripts/ocr_bridge.py. Run on each target platform separately
(macOS builds macOS executable, Windows builds Windows executable).
"""

import subprocess
import sys
import os


def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    project_root = os.path.dirname(script_dir)
    bridge_script = os.path.join(project_root, "scripts", "ocr_bridge.py")

    if not os.path.isfile(bridge_script):
        print(f"Error: Bridge script not found at {bridge_script}")
        sys.exit(1)

    cmd = [
        sys.executable, "-m", "PyInstaller",
        "--onefile",
        "--name", "ocr_bridge",
        "--distpath", os.path.join(project_root, "extraResources"),
        "--workpath", os.path.join(project_root, "build", "pyinstaller"),
        "--specpath", script_dir,
        "--clean",
        "--noconfirm",
        "--noupx",
        "--exclude-module", "PIL.ImageShow",
        "--exclude-module", "PIL.ImageQt",
        "--exclude-module", "PIL.ImageTk",
        bridge_script,
    ]

    print(f"Running: {' '.join(cmd)}")
    result = subprocess.run(cmd, cwd=project_root)

    if result.returncode == 0:
        ext = ".exe" if sys.platform == "win32" else ""
        output_path = os.path.join(project_root, "extraResources", f"ocr_bridge{ext}")
        print(f"\nBuild successful! Output: {output_path}")
    else:
        print(f"\nBuild failed with exit code {result.returncode}")
        sys.exit(result.returncode)


if __name__ == "__main__":
    main()
