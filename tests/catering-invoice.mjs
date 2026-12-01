import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// The Next.js source uses ES modules in a package without "type": "module".
const source = await readFile(new URL('../src/lib/utils.js', import.meta.url), 'utf8');
const { isCatering, normalizeInvoiceContent, cateringDateStatus, cateringTicketStatus } = await import(`data:text/javascript,${encodeURIComponent(source)}`);

for (const item of ['餐饮费', '餐饮餐费', '餐饮服务', '饮品、餐饮餐费、茶水']) {
  assert.equal(isCatering('生产生活服务', item), true);
  assert.equal(normalizeInvoiceContent('生产生活服务', item), '餐饮服务');
}
assert.equal(normalizeInvoiceContent('生产生活服务、餐饮服务', '茶水、糕点'), '餐饮服务');
assert.equal(isCatering(null, '零食、餐费'), true);
assert.equal(isCatering('生产生活服务', '饮品、茶水'), false);
assert.equal(normalizeInvoiceContent('生产生活服务', '饮品、茶水'), '饮品、茶水');
assert.equal(isCatering('生产生活服务', '代收餐饮费'), false);

const catering = { invoiceContent: '餐饮费' };
const dateStatus = (invoiceDate, now) => cateringDateStatus({ ...catering, invoiceDate }, now)?.state;
assert.equal(dateStatus('2025-12-20', new Date(2026, 0, 31)), 'expiring');
assert.equal(dateStatus('2025-12-20', new Date(2026, 1, 1)), 'expired');
assert.equal(dateStatus('2025-11-30', new Date(2026, 1, 1)), 'expired');
assert.equal(dateStatus('2025-09-30', new Date(2026, 0, 1)), 'expired');
assert.equal(dateStatus('2026-08-01', new Date(2026, 10, 26)), 'expiring');
assert.equal(dateStatus('2026-07-31', new Date(2026, 10, 26)), 'expired');
assert.equal(dateStatus('2026-09-01', new Date(2026, 10, 26)), undefined);
assert.equal(cateringDateStatus({ invoiceContent: '办公用品', invoiceDate: '2025-12-20' }, new Date(2026, 1, 1)), null);

const ticket = (fields) => cateringTicketStatus({ ...catering, ...fields });
assert.equal(ticket({ invoiceType: 'ordinary', issuedInHangzhou: true }).blocking, false);
assert.equal(ticket({ invoiceType: 'special', hangzhouOrdinaryConfirmed: true }).blocking, true);
assert.equal(ticket({ invoiceType: 'other', issuedInHangzhou: true }).blocking, true);
for (const issuedInHangzhou of [false, null]) {
  const fields = { invoiceType: 'ordinary', issuedInHangzhou };
  assert.equal(ticket(fields).canConfirm, true);
  assert.equal(ticket(fields).blocking, true);
  assert.equal(ticket({ ...fields, hangzhouOrdinaryConfirmed: true }).blocking, false);
}
assert.equal(ticket({ invoiceContent: '办公用品', invoiceType: 'special' }), null);
