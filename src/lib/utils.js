export function formatAmount(value) {
  const num = parseFloat(value);
  if (isNaN(num)) return '';
  return num.toFixed(2);
}

export function isValidAmount(value) {
  if (value === null || value === undefined || value === '') return false;
  const num = parseFloat(value);
  if (isNaN(num) || num <= 0) return false;
  const parts = String(value).split('.');
  if (parts.length === 2 && parts[1].length > 2) return false;
  return true;
}

export function generateId() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
      });
}

export function amountToDisplay(value) {
  if (value === null || value === undefined) return '';
  const num = parseFloat(value);
  if (isNaN(num)) return '';
  const str = num.toFixed(2);
  return str.replace(/\.?0+$/, '') || '0';
}
