'use client';

import { useState } from 'react';
import { Table, Input, InputNumber, Button, Checkbox, Popconfirm, Tag, Tooltip, message } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import { isValidAmount, isValidDate, normalizeInvoiceContent, cateringDateStatus, cateringTicketStatus } from '../lib/utils';

export default function InvoiceTable({ invoices, onChange, onOpenFile, onDelete, selectedRowKeys, onSelectionChange }) {
  const [editingContentId, setEditingContentId] = useState(null);

  const handleFieldChange = (id, field, value) => {
    const updated = invoices.map((inv) => {
      if (inv.id === id) {
        return { ...inv, [field]: value };
      }
      return inv;
    });
    onChange(updated);
  };

  const handleAmountBlur = (id, value) => {
    if (value !== null && value !== undefined && value !== '' && !isValidAmount(value)) {
      message.warning('发票金额必须为正数，最多两位小数');
    }
  };

  const handleDateChange = (id, value) => {
    handleFieldChange(id, 'invoiceDate', value === '' ? null : value);
  };

  const handleDateBlur = (id, value) => {
    if (value && !isValidDate(value)) {
      message.warning('开票日期格式需为 YYYY-MM-DD');
      return;
    }
    const invoice = invoices.find((inv) => inv.id === id);
    if (!invoice) return;
    if (value && value !== '' && invoice.invoiceDateSource !== 'ocr') {
      const updated = invoices.map((inv) =>
        inv.id === id ? { ...inv, invoiceDate: value, invoiceDateSource: 'manual' } : inv
      );
      onChange(updated);
    } else if (value === '' && invoice.invoiceDateSource === 'manual') {
      const updated = invoices.map((inv) =>
        inv.id === id ? { ...inv, invoiceDate: null, invoiceDateSource: null } : inv
      );
      onChange(updated);
    }
  };

  const columns = [
    {
      title: '文件名',
      dataIndex: 'fileName',
      key: 'fileName',
      width: 250,
      ellipsis: true,
      render: (text, record) => (
        <a
          onClick={(e) => {
            e.preventDefault();
            onOpenFile(record.filePath);
          }}
          title={record.filePath}
        >
          {text}
        </a>
      ),
    },
    {
      title: '开票内容',
      dataIndex: 'invoiceContent',
      key: 'invoiceContent',
      width: 200,
      render: (text, record) => (
        <Input
          value={editingContentId === record.id ? text : normalizeInvoiceContent(record.invoiceCategory, text)}
          placeholder="请输入开票内容"
          onBlur={() => setEditingContentId(null)}
          onChange={(e) => {
            setEditingContentId(record.id);
            handleFieldChange(record.id, 'invoiceContent', e.target.value);
          }}
        />
      ),
    },
    {
      title: '开票日期',
      dataIndex: 'invoiceDate',
      key: 'invoiceDate',
      width: 130,
      render: (text, record) => (
        <Tooltip title={cateringDateStatus(record)?.reason}>
          <Input
            value={text || ''}
            placeholder="YYYY-MM-DD"
            readOnly={record.invoiceDateSource === 'ocr'}
            onChange={(e) => handleDateChange(record.id, e.target.value)}
            onBlur={(e) => handleDateBlur(record.id, e.target.value.trim())}
          />
        </Tooltip>
      ),
    },
    {
      title: '餐饮票种校验',
      key: 'cateringTicket',
      width: 150,
      render: (_, record) => {
        const ticket = cateringTicketStatus(record);
        if (!ticket) return '-';
        if (ticket.canConfirm) {
          return (
            <Tooltip title={ticket.reason}>
              <Checkbox
                checked={record.hangzhouOrdinaryConfirmed === true}
                onChange={(e) => handleFieldChange(record.id, 'hangzhouOrdinaryConfirmed', e.target.checked)}
              >
                确认是杭州普票
              </Checkbox>
            </Tooltip>
          );
        }
        return <Tag color={ticket.blocking ? 'red' : 'green'}>{ticket.reason}</Tag>;
      },
    },
    {
      title: '发票金额',
      dataIndex: 'invoiceAmount',
      key: 'invoiceAmount',
      width: 150,
      render: (text, record) => (
        <InputNumber
          value={text}
          placeholder="0.00"
          min={0}
          precision={2}
          style={{ width: '100%' }}
          onChange={(value) => handleFieldChange(record.id, 'invoiceAmount', value)}
          onBlur={() => handleAmountBlur(record.id, record.invoiceAmount)}
        />
      ),
    },
    {
      title: '发票实报',
      dataIndex: 'reimbursementAmount',
      key: 'reimbursementAmount',
      width: 150,
      render: (value) => {
        if (value === null || value === undefined) return '-';
        return value.toFixed(2);
      },
    },
    {
      title: '操作',
      key: 'action',
      width: 80,
      render: (_, record) => (
        <Popconfirm
          title="确定删除此发票？"
          onConfirm={() => onDelete(record.id)}
          okText="确定"
          cancelText="取消"
        >
          <Button type="text" danger icon={<DeleteOutlined />} size="small" />
        </Popconfirm>
      ),
    },
  ];

  return (
    <Table
      columns={columns}
      dataSource={invoices}
      rowKey="id"
      pagination={false}
      scroll={{ x: 'max-content', y: 400 }}
      size="middle"
      locale={{ emptyText: '请点击上方按钮选择发票文件' }}
      rowClassName={(record) => {
        const date = cateringDateStatus(record);
        return date ? `row-${date.state}` : '';
      }}
      rowSelection={selectedRowKeys !== undefined ? {
        type: 'checkbox',
        selectedRowKeys,
        onChange: onSelectionChange,
      } : undefined}
    />
  );
}
