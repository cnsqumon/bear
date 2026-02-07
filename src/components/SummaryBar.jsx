'use client';

import { Typography } from 'antd';

const { Text } = Typography;

export default function SummaryBar({ invoices }) {
  const totalAmount = invoices.reduce((sum, inv) => {
    const amount = parseFloat(inv.invoiceAmount);
    return sum + (isNaN(amount) ? 0 : amount);
  }, 0);

  const totalReimbursement = invoices.reduce((sum, inv) => {
    const amount = parseFloat(inv.reimbursementAmount);
    return sum + (isNaN(amount) ? 0 : amount);
  }, 0);

  return (
    <div className="flex gap-8 py-3 px-4 bg-white rounded" style={{ borderTop: '1px solid #f0f0f0' }}>
      <Text>
        发票数量：<Text strong>{invoices.length}</Text> 张
      </Text>
      <Text>
        合计发票金额：<Text strong style={{ color: '#1677ff' }}>{totalAmount.toFixed(2)}</Text> 元
      </Text>
      {totalReimbursement > 0 && (
        <Text>
          合计实报金额：<Text strong style={{ color: '#52c41a' }}>{totalReimbursement.toFixed(2)}</Text> 元
        </Text>
      )}
    </div>
  );
}
