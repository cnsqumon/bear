'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { Button, Typography, Popconfirm, Modal, Input, message, Tabs } from 'antd';
import { SettingOutlined, FolderOpenOutlined, ClearOutlined, EditOutlined } from '@ant-design/icons';
import SettingsPage from '../components/SettingsPage';
import InvoiceTable from '../components/InvoiceTable';
import SummaryBar from '../components/SummaryBar';
import AllocationPanel from '../components/AllocationPanel';
import ForeignBillTab from '../components/ForeignBillTab';
import { generateId, isCatering, cateringDateStatus, cateringTicketStatus } from '../lib/utils';
import api from '../lib/api';

const { Title } = Typography;

export default function Home() {
  const [invoices, setInvoices] = useState([]);
  const [currentPage, setCurrentPage] = useState('main');
  const [allocationKey, setAllocationKey] = useState(0);
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [batchEditOpen, setBatchEditOpen] = useState(false);
  const [batchEditValue, setBatchEditValue] = useState('');
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrProgress, setOcrProgress] = useState({ current: 0, total: 0 });
  const abortRef = useRef(false);

  const handleReset = () => {
    setInvoices([]);
    setSelectedRowKeys([]);
    setAllocationKey((k) => k + 1);
  };

  const runAutoOcr = useCallback(async (allInvoices) => {
    const pending = allInvoices.filter(
      (inv) => inv.invoiceContent === '' && inv.invoiceAmount === null
    );
    if (pending.length === 0) return;

    // 加载配置，检查「仅餐饮发票」
    let onlyCatering = false;
    try {
      const configResult = await api.loadConfig();
      if (configResult.success && configResult.data) {
        onlyCatering = configResult.data.onlyCatering === true;
      }
    } catch (_) {
      // 配置加载失败，不启用过滤
    }

    setOcrLoading(true);
    setOcrProgress({ current: 0, total: pending.length });
    abortRef.current = false;

    let successCount = 0;
    let failCount = 0;
    const updatedInvoices = [...allInvoices];

    for (let i = 0; i < pending.length; i++) {
      if (abortRef.current) break;

      setOcrProgress({ current: i + 1, total: pending.length });

      const inv = pending[i];
      try {
        const result = await api.ocrRecognize(inv.filePath);
        if (result.success && result.data) {
          const idx = updatedInvoices.findIndex((item) => item.id === inv.id);
          if (idx !== -1) {
            if (updatedInvoices[idx].invoiceContent === '' && result.data.invoiceContent) {
              updatedInvoices[idx] = {
                ...updatedInvoices[idx],
                invoiceContent: result.data.invoiceContent,
                invoiceCategory: result.data.invoiceCategory ?? null,
              };
            }
            if (updatedInvoices[idx].invoiceAmount === null && result.data.invoiceAmount !== null) {
              updatedInvoices[idx] = { ...updatedInvoices[idx], invoiceAmount: result.data.invoiceAmount };
            }
            if (updatedInvoices[idx].invoiceDate === null && result.data.invoiceDate) {
              updatedInvoices[idx] = {
                ...updatedInvoices[idx],
                invoiceDate: result.data.invoiceDate,
                invoiceDateSource: 'ocr',
              };
            }
            updatedInvoices[idx] = {
              ...updatedInvoices[idx],
              invoiceType: result.data.invoiceType ?? null,
              issuedInHangzhou: result.data.issuedInHangzhou ?? null,
            };
          }
          successCount++;
        } else {
          failCount++;
        }
      } catch (error) {
        failCount++;
      }
    }

    setOcrLoading(false);

    // 「仅餐饮发票」过滤：移除非餐饮发票
    let removedNonCatering = [];
    if (onlyCatering) {
      removedNonCatering = updatedInvoices.filter(
        (inv) => !isCatering(inv.invoiceCategory, inv.invoiceContent)
      );
      const remaining = updatedInvoices.filter(
        (inv) => isCatering(inv.invoiceCategory, inv.invoiceContent)
      );
      // 只保留餐饮发票
      updatedInvoices.length = 0;
      updatedInvoices.push(...remaining);
    }

    setInvoices(updatedInvoices);

    // 提示被移除的非餐饮发票
    if (removedNonCatering.length > 0) {
      Modal.info({
        title: '已移除非餐饮发票',
        width: 520,
        content: (
          <div>
            <p style={{ marginBottom: 8 }}>
              根据「仅餐饮发票」设置，已自动移除以下 {removedNonCatering.length} 张非餐饮发票：
            </p>
            <ul style={{ marginLeft: 16, maxHeight: 240, overflowY: 'auto' }}>
              {removedNonCatering.map((inv) => (
                <li key={inv.id}>{inv.fileName}</li>
              ))}
            </ul>
          </div>
        ),
      });
    }

    const pendingIds = new Set(pending.map((inv) => inv.id));
    const now = new Date();
    const warnings = updatedInvoices.filter((inv) => pendingIds.has(inv.id)).flatMap((inv) => {
      const date = cateringDateStatus(inv, now);
      const ticket = cateringTicketStatus(inv);
      const reasons = [];
      if (date?.state === 'expired') reasons.push(`${date.reason}（${inv.invoiceDate}）`);
      if (ticket?.blocking && !ticket.canConfirm) reasons.push(ticket.reason);
      return reasons.length ? [{ inv, reasons }] : [];
    });

    if (warnings.length > 0) {
      Modal.warning({
        title: '餐饮发票核对提醒',
        width: 520,
        content: (
          <ul style={{ marginLeft: 16, maxHeight: 240, overflowY: 'auto' }}>
            {warnings.map(({ inv, reasons }) => (
              <li key={inv.id}>{inv.fileName}：{reasons.join('；')}</li>
            ))}
          </ul>
        ),
      });
    }

    if (failCount === 0) {
      message.success(`识别完成：成功 ${successCount} 张`);
    } else {
      message.warning(`识别完成：成功 ${successCount} 张，失败 ${failCount} 张`);
    }
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current = true;
    };
  }, []);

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
    try {
      const filePaths = await api.selectFiles();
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
          invoiceCategory: null,
          invoiceAmount: null,
          reimbursementAmount: null,
          invoiceDate: null,
          invoiceDateSource: null,
          invoiceType: null,
          issuedInHangzhou: null,
          hangzhouOrdinaryConfirmed: false,
        };
      });

      const allInvoices = [...invoices, ...newInvoices];
      setInvoices(allInvoices);
      message.success(`已添加 ${newInvoices.length} 个文件`);

      setTimeout(() => {
        runAutoOcr(allInvoices);
      }, 100);
    } catch (error) {
      message.error(`选择文件失败: ${error.message}`);
    }
  };

  const handleOpenFile = async (filePath) => {
    try {
      await api.openFile(filePath);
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

  const handleExportDone = (exportedIds) => {
    setInvoices((prev) => prev.filter((inv) => !exportedIds.includes(inv.id)));
    setSelectedRowKeys((prev) => prev.filter((key) => !exportedIds.includes(key)));
    setAllocationKey((k) => k + 1);
  };

  if (currentPage === 'settings') {
    return <SettingsPage onBack={() => setCurrentPage('main')} />;
  }

  const normalInvoiceTab = (
    <div>
      <div className="flex gap-2 mb-4">
        <Button
          type="primary"
          icon={<FolderOpenOutlined />}
          onClick={handleSelectFiles}
        >
          选择文件
        </Button>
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
          <Button icon={<ClearOutlined />} danger disabled={invoices.length === 0}>
            重置
          </Button>
        </Popconfirm>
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
          onExportDone={handleExportDone}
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

      {ocrLoading && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.45)',
            zIndex: 9999,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: 8,
              padding: '32px 48px',
              textAlign: 'center',
              boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            }}
          >
            <div className="ant-spin ant-spin-lg ant-spin-spinning" style={{ marginBottom: 16 }}>
              <span className="ant-spin-dot ant-spin-dot-spin">
                <i className="ant-spin-dot-item"></i>
                <i className="ant-spin-dot-item"></i>
                <i className="ant-spin-dot-item"></i>
                <i className="ant-spin-dot-item"></i>
              </span>
            </div>
            <div style={{ fontSize: 16, color: '#333' }}>
              正在识别第 {ocrProgress.current}/{ocrProgress.total} 张...
            </div>
            <div style={{ fontSize: 13, color: '#999', marginTop: 8 }}>
              请勿进行其他操作
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const tabItems = [
    {
      key: 'normal',
      label: '普通发票',
      children: normalInvoiceTab,
    },
    {
      key: 'foreign',
      label: 'AI境外账单',
      children: <ForeignBillTab />,
    },
  ];

  return (
    <div className="min-h-screen p-6" style={{ backgroundColor: '#f5f5f5' }}>
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-4">
          <Title level={3} style={{ margin: 0 }}>
            报销助手
          </Title>
          <Button
            icon={<SettingOutlined />}
            onClick={() => setCurrentPage('settings')}
          >
            设置
          </Button>
        </div>
        <Tabs defaultActiveKey="normal" items={tabItems} />
      </div>
    </div>
  );
}
