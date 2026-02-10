const fs = require('fs-extra');
const path = require('path');
const archiver = require('archiver');
const { sanitizeFileName } = require('./sanitizeHandler');
const { validateDirectory } = require('./fileHandler');

/**
 * 创建 ZIP 导出文件
 * @param {Object} params
 * @param {string} params.outputDir - 输出目录
 * @param {Array} params.invoices - 待导出发票列表
 * @param {number} params.totalInvoiceAmount - 合计发票金额
 * @param {number} params.totalReimbursement - 合计实报金额
 * @param {string} params.name - 用户姓名
 * @param {string} params.reimbursementType - 报销类型
 * @returns {Promise<Object>} ExportResult
 */
async function createZipExport({ outputDir, invoices, totalInvoiceAmount, totalReimbursement, name, reimbursementType }) {
  const dirValidation = await validateDirectory(outputDir);
  if (!dirValidation.valid) {
    throw new Error(`输出目录无效: ${dirValidation.error}`);
  }

  if (!invoices || invoices.length === 0) {
    throw new Error('没有可导出的发票');
  }

  for (const inv of invoices) {
    if (!inv.filePath || !inv.invoiceContent || !inv.invoiceAmount || !inv.reimbursementAmount) {
      throw new Error('发票信息不完整');
    }
    const exists = await fs.pathExists(inv.filePath);
    if (!exists) {
      throw new Error(`文件不存在: ${inv.filePath}`);
    }
  }

  const sanitizedName = sanitizeFileName(name);
  const totalEqual = parseFloat(totalInvoiceAmount) === parseFloat(totalReimbursement);
  const baseZipName = totalEqual
    ? `${sanitizedName}-${reimbursementType}-${formatAmount(totalInvoiceAmount)}`
    : `${sanitizedName}-${reimbursementType}-${formatAmount(totalInvoiceAmount)}（实报${formatAmount(totalReimbursement)}）`;
  const zipFileName = await resolveConflict(outputDir, baseZipName, '.zip');
  const zipFilePath = path.join(outputDir, zipFileName);

  await new Promise((resolve, reject) => {
    const output = fs.createWriteStream(zipFilePath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', resolve);
    archive.on('error', reject);

    archive.pipe(output);

    for (const inv of invoices) {
      const sanitizedContent = sanitizeFileName(inv.invoiceContent);
      const amountEqual = parseFloat(inv.invoiceAmount) === parseFloat(inv.reimbursementAmount);
      const internalName = amountEqual
        ? `${sanitizedContent}-${formatAmount(inv.invoiceAmount)}.pdf`
        : `${sanitizedContent}-${formatAmount(inv.invoiceAmount)}（实报${formatAmount(inv.reimbursementAmount)}）.pdf`;
      archive.file(inv.filePath, { name: internalName });
    }

    archive.finalize();
  });

  return {
    zipFilePath,
    zipFileName,
    fileCount: invoices.length,
    success: true,
  };
}

/**
 * 解决文件名冲突，自动添加递增序号后缀
 */
async function resolveConflict(dir, baseName, ext) {
  let fileName = `${baseName}${ext}`;
  let filePath = path.join(dir, fileName);

  if (!(await fs.pathExists(filePath))) {
    return fileName;
  }

  let counter = 1;
  while (true) {
    fileName = `${baseName}(${counter})${ext}`;
    filePath = path.join(dir, fileName);
    if (!(await fs.pathExists(filePath))) {
      return fileName;
    }
    counter++;
  }
}

function formatAmount(value) {
  const num = parseFloat(value);
  if (isNaN(num)) return '0';
  const str = num.toFixed(2);
  return str.replace(/\.?0+$/, '') || '0';
}

module.exports = { createZipExport };
