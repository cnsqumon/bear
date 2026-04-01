'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { Button, Table, InputNumber, Popconfirm, message } from 'antd';
import { FolderOpenOutlined, ClearOutlined, ExportOutlined, DeleteOutlined } from '@ant-design/icons';
import api from '../lib/api';
import { generateId } from '../lib/utils';

export default function ForeignBillTab() {
  const [bills, setBills] = useState([]);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrProgress, setOcrProgress] = useState({ current: 0, total: 0 });
  const [exporting, setExporting] = useState(false);
  const abortRef = useRef(false);

  useEffect(() => {
    return () => {
      abortRef.current = true;
    };
  }, []);

  const runAutoOcr = useCallback(async (allBills) => {
    const pending = allBills.filter((b) => b.usdAmount === null);
    if (pending.length === 0) return;

    setOcrLoading(true);
    setOcrProgress({ current: 0, total: pending.length });
    abortRef.current = false;

    let successCount = 0;
    let failCount = 0;
    const updated = [...allBills];

    for (let i = 0; i < pending.length; i++) {
      if (abortRef.current) break;
      setOcrProgress({ current: i + 1, total: pending.length });

      const bill = pending[i];
      try {
        const result = await api.ocrRecognize(bill.filePath);
        const idx = updated.findIndex((b) => b.id === bill.id);
        if (idx !== -1 && result.success && result.data?.usdAmount != null) {
          updated[idx] = { ...updated[idx], usdAmount: result.data.usdAmount };
          successCount++;
        } else {
          failCount++;
        }
      } catch {
        failCount++;
      }
    }

    setOcrLoading(false);
    setBills(updated);

    if (failCount === 0) {
      message.success(`识别完成：成功 ${successCount} 张`);
    } else {
      message.warning(`识别完成：成功 ${successCount} 张，失败 ${failCount} 张（请手动填写美元金额）`);
    }
  }, []);

  const handleSelectFiles = async () => {
    try {
      const filePaths = await api.selectFiles();
      if (!filePaths || filePaths.length === 0) return;

      const newBills = filePaths.map((filePath) => {
        const parts = filePath.split(/[/\\]/);
        const fileName = parts[parts.length - 1];
        return {
          id: generateId(),
          filePath,
          fileName,
          usdAmount: null,
          cnyAmount: null,
        };
      });

      const allBills = [...bills, ...newBills];
      setBills(allBills);
      message.success(`已添加 ${newBills.length} 个文件`);

      setTimeout(() => {
        runAutoOcr(allBills);
      }, 100);
    } catch (error) {
      message.error(`选择文件失败: ${error.message}`);
    }
  };

  const handleReset = () => {
    setBills([]);
  };

  const handleExport = async () => {
    if (bills.length === 0) {
      message.warning('请先添加账单文件');
      return;
    }

    const incomplete = bills.some(
      (b) => b.usdAmount == null || b.cnyAmount == null || b.usdAmount <= 0 || b.cnyAmount <= 0
    );
    if (incomplete) {
      message.warning('请确保所有账单的美元金额和人民币金额均已填写');
      return;
    }

    let config;
    try {
      const configResult = await api.loadConfig();
      if (!configResult.success || !configResult.data?.name?.trim()) {
        message.warning('请先前往设置页面配置姓名');
        return;
      }
      config = configResult.data;
    } catch {
      message.error('加载配置失败');
      return;
    }

    const dir = await api.selectDirectory();
    if (!dir) return;

    const totalCny = bills.reduce((s, b) => s + (b.cnyAmount || 0), 0);

    setExporting(true);
    try {
      const result = await api.exportForeignZip({
        outputDir: dir,
        invoices: bills.map((b) => ({
          filePath: b.filePath,
          usdAmount: b.usdAmount,
          cnyAmount: b.cnyAmount,
        })),
        totalCny,
        name: config.name.trim(),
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

  const handleFieldChange = (id, field, value) => {
    setBills((prev) => prev.map((b) => (b.id === id ? { ...b, [field]: value } : b)));
  };

  const totalCny = bills.reduce((s, b) => s + (b.cnyAmount || 0), 0);

  const columns = [
    {
      title: '文件名',
      dataIndex: 'fileName',
      key: 'fileName',
      ellipsis: true,
      render: (text, record) => (
        <a
          onClick={(e) => {
            e.preventDefault();
            api.openFile(record.filePath);
          }}
          title={record.filePath}
        >
          {text}
        </a>
      ),
    },
    {
      title: '美元金额（$）',
      dataIndex: 'usdAmount',
      key: 'usdAmount',
      width: 170,
      render: (value, record) => (
        <InputNumber
          value={value}
          placeholder="0.00"
          min={0.01}
          precision={2}
          style={{
            width: '100%',
            borderColor: value == null ? '#ff4d4f' : undefined,
          }}
          status={value == null ? 'error' : ''}
          onChange={(v) => handleFieldChange(record.id, 'usdAmount', v)}
          addonAfter="$"
        />
      ),
    },
    {
      title: '人民币金额（¥）',
      dataIndex: 'cnyAmount',
      key: 'cnyAmount',
      width: 170,
      render: (value, record) => (
        <InputNumber
          value={value}
          placeholder="0.00"
          min={0.01}
          precision={2}
          style={{ width: '100%' }}
          onChange={(v) => handleFieldChange(record.id, 'cnyAmount', v)}
          addonAfter="元"
        />
      ),
    },
    {
      title: '操作',
      key: 'action',
      width: 80,
      render: (_, record) => (
        <Popconfirm
          title="确定删除此账单？"
          onConfirm={() => setBills((prev) => prev.filter((b) => b.id !== record.id))}
          okText="确定"
          cancelText="取消"
        >
          <Button type="text" danger icon={<DeleteOutlined />} size="small" />
        </Popconfirm>
      ),
    },
  ];

  return (
    <div>
      <div className="flex gap-2 mb-4">
        <Button
          type="primary"
          icon={<FolderOpenOutlined />}
          onClick={handleSelectFiles}
        >
          选择文件
        </Button>
        <Popconfirm
          title="确定清空所有账单数据？"
          onConfirm={handleReset}
          okText="确定"
          cancelText="取消"
          disabled={bills.length === 0}
        >
          <Button icon={<ClearOutlined />} danger disabled={bills.length === 0}>
            重置
          </Button>
        </Popconfirm>
      </div>

      <div className="bg-white rounded-lg shadow-sm p-4 mb-4">
        <Table
          columns={columns}
          dataSource={bills}
          rowKey="id"
          pagination={false}
          scroll={{ y: 400 }}
          size="middle"
          locale={{ emptyText: '请点击上方按钮选择账单 PDF 文件' }}
        />
      </div>

      <div
        className="flex items-center justify-between py-3 px-4 bg-white rounded"
        style={{ borderTop: '1px solid #f0f0f0' }}
      >
        <span>
          合计人民币：<strong>{totalCny.toFixed(2)}</strong> 元
        </span>
        <Button
          type="primary"
          icon={<ExportOutlined />}
          onClick={handleExport}
          loading={exporting}
          disabled={bills.length === 0}
          style={{ backgroundColor: '#52c41a', borderColor: '#52c41a' }}
        >
          确认导出
        </Button>
      </div>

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
}
