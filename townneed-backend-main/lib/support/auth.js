const jwt = require("jsonwebtoken");

const SECRET = process.env.SUPPORT_JWT_SECRET || "townneed-support-dev-secret-change-in-production";

function signGuestToken(guestId) {
  return jwt.sign({ sub: guestId, role: "guest" }, SECRET, { expiresIn: "365d" });
}

function signAdminToken({ email, name }) {
  return jwt.sign({ sub: email || "admin", role: "admin", name: name || "Admin" }, SECRET, { expiresIn: "12h" });
}

function verifySupportToken(token) {
  try {
    return jwt.verify(token, SECRET);
  } catch (_error) {
    return null;
  }
}

function decodeUnverifiedPayload(token) {
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 3) return null;
    return JSON.parse(Buffer.from(parts[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
  } catch (_error) {
    return null;
  }
}

function getBearerToken(request) {
  const header = request.headers.get ? request.headers.get("authorization") : request.headers?.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  return header.slice("Bearer ".length).trim();
}

function requireAuth(request) {
  const token = getBearerToken(request);
  if (!token) return null;
  return verifySupportToken(token);
}

function requireUnverifiedAdmin(request) {
  const token = getBearerToken(request);
  const payload = token ? decodeUnverifiedPayload(token) : null;
  if (!payload || payload.role !== "admin") return null;
  if (payload.exp && Date.now() >= payload.exp * 1000) return null;
  return payload;
}

module.exports = {
  signGuestToken,
  signAdminToken,
  verifySupportToken,
  decodeUnverifiedPayload,
  getBearerToken,
  requireAuth,
  requireUnverifiedAdmin,
};
