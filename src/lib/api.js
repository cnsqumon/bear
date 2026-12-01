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
        currentYm: params.currentYm,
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
  checkUpdate: () => invoke('cmd_check_update'),
  installUpdate: (version) => invoke('cmd_install_update', { version }),
  loadConfig: () => invoke('cmd_config_load'),
  saveConfig: (config) => invoke('cmd_config_save', { config }),
  deleteFiles: (filePaths) => invoke('cmd_delete_files', { filePaths }),
  moveFiles: (params) => invoke('cmd_move_files', {
    params: {
      filePaths: params.filePaths,
      archiveDir: params.archiveDir,
    },
  }),
};

export default api;
