'use client';

import { useState, useRef } from 'react';
import { Button, Typography, Popconfirm, Modal, Input, message } from 'antd';
import { FolderOpenOutlined, SettingOutlined, ClearOutlined, EditOutlined } from '@ant-design/icons';
import SettingsPage from '../components/SettingsPage';
import OcrButton from '../components/OcrButton';
import InvoiceTable from '../components/InvoiceTable';
import SummaryBar from '../components/SummaryBar';
import AllocationPanel from '../components/AllocationPanel';
import { generateId } from '../lib/utils';

const { Title } = Typography;

export default function Home() {
  const [invoices, setInvoices] = useState([]);
  const [currentPage, setCurrentPage] = useState('main');
  const [allocationKey, setAllocationKey] = useState(0);
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [batchEditOpen, setBatchEditOpen] = useState(false);
  const [batchEditValue, setBatchEditValue] = useState('');
  const ocrButtonRef = useRef(null);

  const handleReset = () => {
    setInvoices([]);
    setSelectedRowKeys([]);
    setAllocationKey((k) => k + 1);
  };

  const handleBatchEdit = () => {
    setBatchEditValue('');
    setBatchEditOpen(true);
  };

  const handleBatchEditConfirm = () => {
    if (!batchEditValue.trim()) {
      message.warning('请输入开票内容');
      return;
    }
    setInvoices((prev) =>
      prev.map((inv) =>
        selectedRowKeys.includes(inv.id)
          ? { ...inv, invoiceContent: batchEditValue.trim() }
          : inv
      )
    );
    setSelectedRowKeys([]);
    setBatchEditOpen(false);
    message.success(`已更新 ${selectedRowKeys.length} 张发票的开票内容`);
  };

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

      const allInvoices = [...invoices, ...newInvoices];
      setInvoices(allInvoices);
      message.success(`已添加 ${newInvoices.length} 个文件`);

      if (window.electronAPI) {
        try {
          const configResult = await window.electronAPI.loadOcrConfig();
          if (configResult.success && configResult.data.autoOcr) {
            if (configResult.data.secretId && configResult.data.secretKey) {
              setTimeout(() => {
                if (ocrButtonRef.current) {
                  ocrButtonRef.current.triggerOcr(allInvoices);
                }
              }, 100);
            } else {
              message.warning('OCR 服务未配置，请先前往设置页面配置');
            }
          }
        } catch (error) {
          // auto-OCR config check failed silently
        }
      }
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

  if (currentPage === 'settings') {
    return <SettingsPage onBack={() => setCurrentPage('main')} />;
  }

  return (
    <div className="min-h-screen p-6" style={{ backgroundColor: '#f5f5f5' }}>
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-4">
          <Title level={3} style={{ margin: 0 }}>
            报销助手
          </Title>
          <div className="flex gap-2">
            <Button
              type="primary"
              icon={<FolderOpenOutlined />}
              onClick={handleSelectFiles}
            >
              选择文件
            </Button>
            <OcrButton
              ref={ocrButtonRef}
              invoices={invoices}
              onOcrComplete={(updated) => setInvoices(updated)}
            />
            <Button
              icon={<EditOutlined />}
              onClick={handleBatchEdit}
              disabled={selectedRowKeys.length === 0}
            >
              批量修改开票内容
            </Button>
            <Popconfirm
              title="确定清空所有发票数据？"
              onConfirm={handleReset}
              okText="确定"
              cancelText="取消"
              disabled={invoices.length === 0}
            >
              <Button
                icon={<ClearOutlined />}
                danger
                disabled={invoices.length === 0}
              >
                重置
              </Button>
            </Popconfirm>
            <Button
              icon={<SettingOutlined />}
              onClick={() => setCurrentPage('settings')}
            >
              设置
            </Button>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm p-4 mb-4">
          <InvoiceTable
            invoices={invoices}
            onChange={setInvoices}
            onOpenFile={handleOpenFile}
            onDelete={(id) => {
              setInvoices((prev) => prev.filter((inv) => inv.id !== id));
              setSelectedRowKeys((prev) => prev.filter((key) => key !== id));
            }}
            selectedRowKeys={selectedRowKeys}
            onSelectionChange={setSelectedRowKeys}
          />
        </div>

        <div className="flex flex-col gap-2">
          <SummaryBar invoices={invoices} />
          <AllocationPanel
            key={allocationKey}
            invoices={invoices}
            onAllocationComplete={handleAllocationComplete}
          />
        </div>

        <Modal
          title="批量修改开票内容"
          open={batchEditOpen}
          onOk={handleBatchEditConfirm}
          onCancel={() => setBatchEditOpen(false)}
          okText="确定"
          cancelText="取消"
        >
          <p style={{ marginBottom: 8 }}>将选中的 {selectedRowKeys.length} 张发票的开票内容统一修改为：</p>
          <Input
            value={batchEditValue}
            onChange={(e) => setBatchEditValue(e.target.value)}
            placeholder="请输入开票内容"
          />
        </Modal>
      </div>
    </div>
  );
}
