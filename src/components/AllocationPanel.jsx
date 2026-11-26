'use client';

import { useState } from 'react';
import { InputNumber, Button, Space, Modal, Radio, message } from 'antd';
import { CalculatorOutlined, ExportOutlined } from '@ant-design/icons';
import api from '../lib/api';
import { cateringTicketStatus } from '../lib/utils';

function hasBlockedCateringTicket(invoices) {
  for (const invoice of invoices) {
    const ticket = cateringTicketStatus(invoice);
    if (ticket?.blocking) {
      message.warning(`${invoice.fileName}：${ticket.reason}`);
      return true;
    }
  }
  return false;
}

export default function AllocationPanel({ invoices, onAllocationComplete, onExportDone }) {
  const [targetAmount, setTargetAmount] = useState(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [allocated, setAllocated] = useState(false);
  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [selectedType, setSelectedType] = useState(null);
  const [exportConfig, setExportConfig] = useState(null);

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
    if (hasBlockedCateringTicket(invoices)) return;

    setLoading(true);
    try {
      const now = new Date();
      const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

      const result = await api.allocate({
        targetAmount,
        currentYm,
        invoices: invoices.map((inv) => ({
          id: inv.id,
          invoiceAmount: inv.invoiceAmount,
          invoiceContent: inv.invoiceContent,
          invoiceCategory: inv.invoiceCategory ?? null,
          invoiceDate: inv.invoiceDate,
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

    try {
      const configResult = await api.loadConfig();
      if (!configResult.success) {
        message.error('加载配置失败');
        return;
      }
      const config = configResult.data;

      if (!config.name || config.name.trim() === '') {
        message.warning('请先前往设置页面配置姓名');
        return;
      }

      if (!config.reimbursementTypes || config.reimbursementTypes.length === 0) {
        message.warning('请先前往设置页面勾选常用报销类型');
        return;
      }

      setExportConfig(config);
      setSelectedType(config.reimbursementTypes[0]);
      setTypeModalOpen(true);
    } catch (error) {
      message.error('加载配置失败');
    }
  };

  const handleTypeConfirm = async () => {
    if (!selectedType) {
      message.warning('请选择报销类型');
      return;
    }

    setTypeModalOpen(false);

    const exportInvoices = invoices.filter((inv) => inv.reimbursementAmount > 0);
    if (exportInvoices.length === 0) {
      message.warning('没有可导出的发票（所有实报金额为 0）');
      return;
    }
    if (hasBlockedCateringTicket(exportInvoices)) return;

    const dir = await api.selectDirectory();
    if (!dir) return;

    const totalInvoiceAmount = exportInvoices.reduce((s, inv) => s + (inv.invoiceAmount || 0), 0);
    const totalReimbursement = exportInvoices.reduce((s, inv) => s + inv.reimbursementAmount, 0);

    setExporting(true);
    try {
      const result = await api.exportZip({
        outputDir: dir,
        invoices: exportInvoices.map((inv) => ({
          filePath: inv.filePath,
          invoiceContent: inv.invoiceContent,
          invoiceAmount: inv.invoiceAmount,
          reimbursementAmount: inv.reimbursementAmount,
        })),
        totalInvoiceAmount,
        totalReimbursement,
        name: exportConfig.name.trim(),
        reimbursementType: selectedType,
      });

      if (result.success) {
        const exportedIds = exportInvoices.map((inv) => inv.id);
        const exportedPaths = exportInvoices.map((inv) => inv.filePath);

        if (exportConfig.deleteSourceAfterExport) {
          const archiveDir = exportConfig.archiveDir;
          if (archiveDir) {
            // 有归档目录：移动而非删除
            try {
              const moveResult = await api.moveFiles({
                filePaths: exportedPaths,
                archiveDir,
              });
              if (moveResult.success) {
                const { moved, failed } = moveResult.data;
                if (failed.length === 0) {
                  message.success(
                    `导出成功：${result.data.zipFileName}，已归档 ${moved} 个源文件`
                  );
                } else {
                  const failedNames = failed.map((f) => f.fileName).join('、');
                  message.warning(
                    `导出成功，已归档 ${moved} 个源文件；${failed.length} 个归档失败：${failedNames}`
                  );
                }
              } else {
                message.warning(`导出成功，但归档源文件失败：${moveResult.error || '未知错误'}`);
              }
            } catch (e) {
              message.warning(`导出成功，但归档源文件出错：${e.message || e}`);
            }
          } else {
            // 无归档目录：删除
            try {
              const delResult = await api.deleteFiles(exportedPaths);
              if (delResult.success) {
                const { deleted, failed } = delResult.data;
                if (failed.length === 0) {
                  message.success(
                    `导出成功：${result.data.zipFileName}，已删除 ${deleted} 个源文件`
                  );
                } else {
                  const failedNames = failed.map((f) => f.fileName).join('、');
                  message.warning(
                    `导出成功，已删除 ${deleted} 个源文件；${failed.length} 个删除失败：${failedNames}`
                  );
                }
              } else {
                message.warning(`导出成功，但删除源文件失败：${delResult.error || '未知错误'}`);
              }
            } catch (e) {
              message.warning(`导出成功，但删除源文件出错：${e.message || e}`);
            }
          }
        } else {
          message.success(
            `导出成功: ${result.data.zipFileName}（${result.data.fileCount} 个文件）`
          );
        }

        if (onExportDone) {
          onExportDone(exportedIds);
        }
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
      <Modal
        title="选择报销类型"
        open={typeModalOpen}
        onOk={handleTypeConfirm}
        onCancel={() => setTypeModalOpen(false)}
        okText="确认导出"
        cancelText="取消"
      >
        <Radio.Group
          value={selectedType}
          onChange={(e) => setSelectedType(e.target.value)}
          style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          {exportConfig?.reimbursementTypes?.map((type) => (
            <Radio key={type} value={type}>{type}</Radio>
          ))}
        </Radio.Group>
      </Modal>
    </div>
  );
}
