// NOTE: In Electron + Next.js static export mode, API routes are only
// available during development. In production, all file operations go
// through IPC (window.electronAPI). This route exists for dev-mode
// compatibility only.

import { NextResponse } from 'next/server';

export async function POST(request) {
  try {
    const { filePath } = await request.json();

    if (!filePath) {
      return NextResponse.json(
        { success: false, error: '文件路径不能为空' },
        { status: 400 }
      );
    }

    // In dev mode, we cannot call shell.openPath directly from Next.js.
    // The frontend should use window.electronAPI.openFile() via IPC instead.
    return NextResponse.json({
      success: false,
      error: '请通过 Electron IPC 调用 openFile',
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: `打开文件失败: ${error.message}` },
      { status: 500 }
    );
  }
}
