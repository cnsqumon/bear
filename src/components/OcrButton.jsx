'use client';

import { useState, useRef, useCallback, forwardRef, useImperativeHandle, useEffect } from 'react';
import { Button, message } from 'antd';
import { ScanOutlined } from '@ant-design/icons';

const OcrButton = forwardRef(function OcrButton({ invoices, onOcrComplete }, ref) {
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrProgress, setOcrProgress] = useState({ current: 0, total: 0 });
  const abortRef = useRef(false);

  const runOcrRecognition = useCallback(async (targetInvoices) => {
    const pending = targetInvoices.filter(
      (inv) => inv.invoiceContent === '' || inv.invoiceAmount === null || inv.invoiceAmount === undefined
    );

    if (pending.length === 0) {
      message.info('所有发票信息已完整，无需识别');
      return;
    }

    const configResult = await window.electronAPI.loadOcrConfig();
    if (!configResult.success || !configResult.data.secretId || !configResult.data.secretKey) {
      message.warning('OCR 服务未配置，请先前往设置页面配置');
      return;
    }

    setOcrLoading(true);
    setOcrProgress({ current: 0, total: pending.length });
    abortRef.current = false;

    let successCount = 0;
    let failCount = 0;
    const updatedInvoices = [...targetInvoices];

    for (let i = 0; i < pending.length; i++) {
      if (abortRef.current) break;

      setOcrProgress({ current: i + 1, total: pending.length });

      const inv = pending[i];
      try {
        const result = await window.electronAPI.ocrRecognize(inv.filePath);
        if (result.success && result.data) {
          const idx = updatedInvoices.findIndex((item) => item.id === inv.id);
          if (idx !== -1) {
            if (updatedInvoices[idx].invoiceContent === '' && result.data.invoiceContent) {
              updatedInvoices[idx] = { ...updatedInvoices[idx], invoiceContent: result.data.invoiceContent };
            }
            if ((updatedInvoices[idx].invoiceAmount === null || updatedInvoices[idx].invoiceAmount === undefined) && result.data.invoiceAmount !== null) {
              updatedInvoices[idx] = { ...updatedInvoices[idx], invoiceAmount: result.data.invoiceAmount };
            }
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
    onOcrComplete(updatedInvoices);

    if (failCount === 0) {
      message.success(`识别完成：成功 ${successCount} 张`);
    } else {
      message.warning(`识别完成：成功 ${successCount} 张，失败 ${failCount} 张`);
    }
  }, [onOcrComplete]);

  const handleClick = useCallback(() => {
    if (!window.electronAPI) {
      message.error('请在 Electron 环境中运行本程序');
      return;
    }
    runOcrRecognition(invoices);
  }, [invoices, runOcrRecognition]);

  useEffect(() => {
    return () => {
      abortRef.current = true;
    };
  }, []);

  useImperativeHandle(ref, () => ({
    triggerOcr: (targetInvoices) => runOcrRecognition(targetInvoices),
  }), [runOcrRecognition]);

  return (
    <>
      <Button
        icon={<ScanOutlined />}
        onClick={handleClick}
        disabled={ocrLoading || invoices.length === 0}
      >
        OCR 识别
      </Button>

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
    </>
  );
});

export default OcrButton;
