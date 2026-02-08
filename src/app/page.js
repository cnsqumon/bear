'use client';

import { useState } from 'react';
import { Button, Typography, message } from 'antd';
import { FolderOpenOutlined } from '@ant-design/icons';
import InvoiceTable from '../components/InvoiceTable';
import SummaryBar from '../components/SummaryBar';
import AllocationPanel from '../components/AllocationPanel';
import { generateId } from '../lib/utils';

const { Title } = Typography;

export default function Home() {
  const [invoices, setInvoices] = useState([]);

  const handleSelectFiles = async () => {
    if (!window.electronAPI) {
      message.error('请在 Electron 环境中运行本程序');
      return;
    }

    try {
      const filePaths = await window.electronAPI.selectFiles();
      if (!filePaths || filePaths.length === 0) return;

      const newInvoices = filePaths.map((filePath) => {
        const parts = filePath.split(/[/\\]/);
        const fileName = parts[parts.length - 1];
        return {
          id: generateId(),
          filePath,
          fileName,
          extension: '.pdf',
          invoiceContent: '',
          invoiceAmount: null,
          reimbursementAmount: null,
        };
      });

      setInvoices((prev) => [...prev, ...newInvoices]);
      message.success(`已添加 ${newInvoices.length} 个文件`);
    } catch (error) {
      message.error(`选择文件失败: ${error.message}`);
    }
  };

  const handleOpenFile = async (filePath) => {
    if (!window.electronAPI) {
      message.error('请在 Electron 环境中运行本程序');
      return;
    }
    try {
      await window.electronAPI.openFile(filePath);
    } catch (error) {
      message.error(`打开文件失败: ${error.message}`);
    }
  };

  const handleAllocationComplete = (allocations) => {
    setInvoices((prev) =>
      prev.map((inv) => {
        const alloc = allocations.find((a) => a.invoiceId === inv.id);
        if (alloc) {
          return { ...inv, reimbursementAmount: alloc.reimbursementAmount };
        }
        return inv;
      })
    );
  };

  return (
    <div className="min-h-screen p-6" style={{ backgroundColor: '#f5f5f5' }}>
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-4">
          <Title level={3} style={{ margin: 0 }}>
            发票批量重命名
          </Title>
          <Button
            type="primary"
            icon={<FolderOpenOutlined />}
            onClick={handleSelectFiles}
          >
            选择文件
          </Button>
        </div>

        <div className="bg-white rounded-lg shadow-sm p-4 mb-4">
          <InvoiceTable
            invoices={invoices}
            onChange={setInvoices}
            onOpenFile={handleOpenFile}
            onDelete={(id) => setInvoices((prev) => prev.filter((inv) => inv.id !== id))}
          />
        </div>

        <div className="flex flex-col gap-2">
          <SummaryBar invoices={invoices} />
          <AllocationPanel
            invoices={invoices}
            onAllocationComplete={handleAllocationComplete}
          />
        </div>
      </div>
    </div>
  );
}
