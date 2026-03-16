#!/usr/bin/env python3
"""
Build script for packaging ocr_bridge.py with Nuitka.

Usage:
    python pyinstaller/build_ocr_bridge.py

This script runs Nuitka to compile ocr_bridge.py into a native
standalone executable. Nuitka produces ahead-of-time compiled
binaries that start instantly (no decompression like PyInstaller).
Run on each target platform separately.
"""

import subprocess
import sys
import os
import shutil


def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    project_root = os.path.dirname(script_dir)
    bridge_script = os.path.join(project_root, "scripts", "ocr_bridge.py")
    output_dir = os.path.join(project_root, "extraResources")

    if not os.path.isfile(bridge_script):
        print(f"Error: Bridge script not found at {bridge_script}")
        sys.exit(1)

    os.makedirs(output_dir, exist_ok=True)

    cmd = [
        sys.executable, "-m", "nuitka",
        "--onefile",
        "--output-filename=ocr_bridge" + (".exe" if sys.platform == "win32" else ""),
        "--output-dir=" + os.path.join(project_root, "build", "nuitka"),
        "--remove-output",
        "--assume-yes-for-downloads",
        "--nofollow-import-to=PIL.ImageShow",
        "--nofollow-import-to=PIL.ImageQt",
        "--nofollow-import-to=PIL.ImageTk",
        bridge_script,
    ]

    print(f"Running: {' '.join(cmd)}")
    result = subprocess.run(cmd, cwd=project_root)

    if result.returncode != 0:
        print(f"\nBuild failed with exit code {result.returncode}")
        sys.exit(result.returncode)

    # Move the compiled binary to extraResources
    ext = ".exe" if sys.platform == "win32" else ""
    built = os.path.join(project_root, "build", "nuitka", f"ocr_bridge{ext}")
    dest = os.path.join(output_dir, f"ocr_bridge{ext}")

    if os.path.isfile(built):
        shutil.move(built, dest)
        print(f"\nBuild successful! Output: {dest}")
    else:
        print(f"\nError: Expected output not found at {built}")
        sys.exit(1)


if __name__ == "__main__":
    main()
