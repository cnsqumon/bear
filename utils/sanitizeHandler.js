const INVALID_CHARS = /[/\\:*?"<>|]/g;

function sanitizeFileName(name) {
  let sanitized = name.replace(INVALID_CHARS, '_');
  sanitized = sanitized.replace(/_{2,}/g, '_');
  sanitized = sanitized.replace(/^[\s.]+|[\s.]+$/g, '');
  if (!sanitized) {
    sanitized = 'unnamed';
  }
  return sanitized;
}

module.exports = { sanitizeFileName };
