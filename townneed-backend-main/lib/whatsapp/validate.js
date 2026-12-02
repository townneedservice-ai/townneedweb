function sanitizeText(value, { maxLength = 500 } = {}) {
  if (typeof value !== "string") return "";
  return value
    .replace(/<[^>]*>/g, "")
    .trim()
    .slice(0, maxLength);
}

function normalizeWhatsAppNumber(value) {
  const trimmed = String(value || "").replace(/[\s\-()]/g, "");

  if (/^\+[1-9]\d{6,14}$/.test(trimmed)) {
    return trimmed;
  }

  // A bare 10-digit Indian mobile number (starts 6-9) is a very natural thing to type
  // without the country code - assume +91 rather than rejecting it outright.
  if (/^[6-9]\d{9}$/.test(trimmed)) {
    return `+91${trimmed}`;
  }

  return trimmed;
}

function isValidWhatsAppNumber(value) {
  const digitsOnly = String(value || "").replace(/[\s\-()]/g, "");
  return /^\+[1-9]\d{6,14}$/.test(digitsOnly);
}

function toWhatsAppDigits(value) {
  return String(value || "").replace(/[^\d]/g, "");
}

module.exports = { sanitizeText, normalizeWhatsAppNumber, isValidWhatsAppNumber, toWhatsAppDigits };
