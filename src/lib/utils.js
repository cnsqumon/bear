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

/**
 * 判断是否为餐饮服务发票。
 * 优先按税收分类编码（invoiceCategory）匹配；无 category 时回退到 invoiceContent。
 * @param {string|null} invoiceCategory 税收分类编码，如 "餐饮服务"
 * @param {string} [invoiceContent] 开票内容（回退用）
 * @returns {boolean}
 */
export function isCatering(invoiceCategory, invoiceContent) {
  if (typeof invoiceCategory === 'string' && invoiceCategory.length > 0) {
    return invoiceCategory.includes('餐饮服务');
  }
  return typeof invoiceContent === 'string' && invoiceContent.includes('餐饮服务');
}

/**
 * 按自然月计算开票日期与当前日期的月差。
 * 月差 = currentYM - invoiceYM，只比较年月，忽略日。
 * @param {string} invoiceDate 格式 "YYYY-MM-DD" 或 "YYYY-MM"
 * @param {Date} [now] 可选，默认当前系统时间（供测试注入）
 * @returns {number|null} 若日期格式无效返回 null
 */
export function monthDiff(invoiceDate, now = new Date()) {
  if (typeof invoiceDate !== 'string') return null;
  const m = invoiceDate.match(/^(\d{4})-(\d{2})/);
  if (!m) return null;
  const invY = parseInt(m[1], 10);
  const invM = parseInt(m[2], 10);
  if (invM < 1 || invM > 12) return null;
  return (now.getFullYear() * 12 + (now.getMonth() + 1)) - (invY * 12 + invM);
}

/**
 * 校验 "YYYY-MM-DD" 字符串格式是否合法（语法 + 月份范围）。
 * 不做日期是否真实存在的校验（2月30日也通过）。
 * @param {string} s
 * @returns {boolean}
 */
export function isValidDate(s) {
  if (typeof s !== 'string') return false;
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const mo = parseInt(m[2], 10);
  const d = parseInt(m[3], 10);
  return mo >= 1 && mo <= 12 && d >= 1 && d <= 31;
}
