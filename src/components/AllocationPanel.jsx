'use client';

import { useState } from 'react';
import { InputNumber, Button, Space, message } from 'antd';
import { CalculatorOutlined, ExportOutlined } from '@ant-design/icons';

export default function AllocationPanel({ invoices, onAllocationComplete }) {
  const [targetAmount, setTargetAmount] = useState(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [allocated, setAllocated] = useState(false);

  const handleAllocate = async () => {
    if (!targetAmount && targetAmount !== 0) {
      message.warning('请输入目标实报金额');
      return;
    }

    const incomplete = invoices.some(
      (inv) => !inv.invoiceContent || !inv.invoiceAmount || inv.invoiceAmount <= 0
    );
    if (incomplete) {
      message.warning('请先完成所有发票的开票内容和发票金额填写');
      return;
    }

    if (!window.electronAPI) {
      message.error('请在 Electron 环境中运行');
      return;
    }

    setLoading(true);
    try {
      const result = await window.electronAPI.allocate({
        targetAmount,
        invoices: invoices.map((inv) => ({
          id: inv.id,
          invoiceAmount: inv.invoiceAmount,
        })),
      });

      if (result.success) {
        onAllocationComplete(result.data.allocations);
        setAllocated(true);
        message.success('实报金额分配完成');
      } else {
        message.error(result.error || '分配失败');
      }
    } catch (error) {
      message.error(`分配失败: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    if (!allocated) {
      message.warning('请先执行实报金额分配');
      return;
    }

    if (!window.electronAPI) {
      message.error('请在 Electron 环境中运行');
      return;
    }

    const dir = await window.electronAPI.selectDirectory();
    if (!dir) return;

    const exportInvoices = invoices.filter((inv) => inv.reimbursementAmount > 0);
    if (exportInvoices.length === 0) {
      message.warning('没有可导出的发票（所有实报金额为 0）');
      return;
    }

    const totalInvoiceAmount = invoices.reduce((s, inv) => s + (inv.invoiceAmount || 0), 0);
    const totalReimbursement = exportInvoices.reduce((s, inv) => s + inv.reimbursementAmount, 0);

    setExporting(true);
    try {
      const result = await window.electronAPI.exportZip({
        outputDir: dir,
        invoices: exportInvoices.map((inv) => ({
          filePath: inv.filePath,
          invoiceContent: inv.invoiceContent,
          invoiceAmount: inv.invoiceAmount,
          reimbursementAmount: inv.reimbursementAmount,
        })),
        totalInvoiceAmount,
        totalReimbursement,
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

  return (
    <div className="flex items-center gap-4 py-3 px-4 bg-white rounded" style={{ borderTop: '1px solid #f0f0f0' }}>
      <span>目标实报金额：</span>
      <InputNumber
        value={targetAmount}
        onChange={(value) => {
          setTargetAmount(value);
          setAllocated(false);
        }}
        placeholder="请输入目标金额"
        min={0}
        precision={2}
        style={{ width: 200 }}
        addonAfter="元"
      />
      <Space>
        <Button
          type="primary"
          icon={<CalculatorOutlined />}
          onClick={handleAllocate}
          loading={loading}
          disabled={invoices.length === 0}
        >
          计算
        </Button>
        <Button
          type="primary"
          icon={<ExportOutlined />}
          onClick={handleExport}
          loading={exporting}
          disabled={!allocated}
          style={{ backgroundColor: '#52c41a', borderColor: '#52c41a' }}
        >
          确认导出
        </Button>
      </Space>
    </div>
  );
}
