import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// The Next.js source uses ES modules in a package without "type": "module".
const source = await readFile(new URL('../src/lib/utils.js', import.meta.url), 'utf8');
const { cateringDateStatus, cateringTicketStatus } = await import(`data:text/javascript,${encodeURIComponent(source)}`);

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
assert.equal(ticket({ invoiceType: 'ordinary', issuedInHangzhou: false, hangzhouOrdinaryConfirmed: true }).blocking, true);
assert.equal(ticket({ invoiceType: 'ordinary', issuedInHangzhou: null }).canConfirm, true);
assert.equal(ticket({ invoiceType: 'ordinary', issuedInHangzhou: null }).blocking, true);
assert.equal(ticket({ invoiceType: 'ordinary', issuedInHangzhou: null, hangzhouOrdinaryConfirmed: true }).blocking, false);
assert.equal(ticket({ invoiceContent: '办公用品', invoiceType: 'special' }), null);
