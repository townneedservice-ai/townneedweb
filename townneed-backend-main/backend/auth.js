const crypto = require("crypto");

const DEFAULT_JWT_SECRET = "dev-townneed-jwt-secret";
const JWT_TTL_SECONDS = 60 * 60 * 24 * 7;
const DEFAULT_ADMIN_EMAIL = "admin@townneed.com";
const DEFAULT_ADMIN_PASSWORD = "admin1234";

function getJwtSecret() {
  return process.env.JWT_SECRET || DEFAULT_JWT_SECRET;
}

function signJwt(payload, secret = getJwtSecret(), ttlSeconds = JWT_TTL_SECONDS) {
  const issuedAt = Math.floor(Date.now() / 1000);
  const header = { alg: "HS256", typ: "JWT" };
  const fullPayload = {
    ...payload,
    iat: issuedAt,
    exp: issuedAt + ttlSeconds,
  };

  const encodedHeader = Buffer.from(JSON.stringify(header)).toString("base64url");
  const encodedPayload = Buffer.from(JSON.stringify(fullPayload)).toString("base64url");
  const tokenBody = `${encodedHeader}.${encodedPayload}`;
  const signature = crypto.createHmac("sha256", secret).update(tokenBody).digest("base64url");

  return `${tokenBody}.${signature}`;
}

function base64UrlJson(value) {
  return JSON.parse(Buffer.from(String(value), "base64url").toString("utf8"));
}

function verifyJwt(token, secret = getJwtSecret()) {
  const raw = String(token || "").trim();
  if (!raw) {
    return null;
  }

  const parts = raw.split(".");
  if (parts.length !== 3) {
    return null;
  }

  const [encodedHeader, encodedPayload, providedSignature] = parts;
  const tokenBody = `${encodedHeader}.${encodedPayload}`;
  const expectedSignature = crypto.createHmac("sha256", secret).update(tokenBody).digest("base64url");

  const provided = Buffer.from(providedSignature);
  const expected = Buffer.from(expectedSignature);

  if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) {
    return null;
  }

  try {
    const payload = base64UrlJson(encodedPayload);
    const now = Math.floor(Date.now() / 1000);

    if (payload?.exp && Number(payload.exp) < now) {
      return null;
    }

    return payload;
  } catch (_error) {
    return null;
  }
}

function normalizeBookingStatus(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function parseCookieHeader(cookieHeader) {
  const cookies = {};
  String(cookieHeader || "")
    .split(";")
    .map((item) => item.trim())
    .filter(Boolean)
    .forEach((item) => {
      const index = item.indexOf("=");
      if (index === -1) {
        return;
      }

      const name = item.slice(0, index).trim();
      const value = item.slice(index + 1).trim();
      cookies[name] = decodeURIComponent(value);
    });

  return cookies;
}

function getTokenFromRequest(req) {
  const authHeader = String(req?.headers?.authorization || "");
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    return authHeader.slice(7).trim();
  }

  const cookies = parseCookieHeader(req?.headers?.cookie);
  return cookies["townneed-auth-token"] || cookies["admin-auth-token"] || null;
}

function getAuthSession(req) {
  return verifyJwt(getTokenFromRequest(req));
}

function getAdminCredentials() {
  return {
    email: String(process.env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).trim().toLowerCase(),
    password: String(process.env.ADMIN_PASSWORD || DEFAULT_ADMIN_PASSWORD),
    name: process.env.ADMIN_NAME || "Admin",
  };
}

function authenticateAdmin(email, password) {
  const admin = getAdminCredentials();
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const normalizedPassword = String(password || "");

  if (!normalizedEmail || !normalizedPassword) {
    return null;
  }

  if (normalizedEmail !== admin.email || normalizedPassword !== admin.password) {
    return null;
  }

  return {
    email: admin.email,
    name: admin.name,
    role: "admin",
  };
}

async function ensureCustomerAuthSchema(prisma) {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "UserAccount" (
      "id" SERIAL PRIMARY KEY,
      "fullName" TEXT NOT NULL,
      "contactNumber" TEXT NOT NULL UNIQUE,
      "address" TEXT NOT NULL,
      "locality" TEXT NOT NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await prisma.$executeRawUnsafe(`
    ALTER TABLE "Booking"
    ADD COLUMN IF NOT EXISTS "userId" INTEGER
  `);

  await prisma.$executeRawUnsafe(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM information_schema.table_constraints
        WHERE constraint_name = 'Booking_userId_fkey'
      ) THEN
        ALTER TABLE "Booking"
        ADD CONSTRAINT "Booking_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "UserAccount"("id")
        ON DELETE SET NULL
      ;
      END IF;
    END $$;
  `);
}

async function normalizeExistingBookingStatuses(prisma) {
  await prisma.$executeRawUnsafe(`
    UPDATE "Booking"
    SET "status" = CASE
      WHEN lower(trim("status")) IN ('unassigned', 'assigned', 'in_progress', 'completed', 'canceled') THEN lower(trim("status"))
      WHEN lower(trim("status")) IN ('in progress', 'in-progress') THEN 'in_progress'
      WHEN lower(trim("status")) IN ('cancelled', 'canceled') THEN 'canceled'
      ELSE regexp_replace(lower(trim("status")), '[\\s-]+', '_', 'g')
    END
    WHERE "status" IS NOT NULL
      AND "status" <> ''
  `);
}

async function upsertCustomerAccount(prisma, customer) {
  const rows = await prisma.$queryRaw`
      INSERT INTO "UserAccount" ("fullName", "contactNumber", "address", "locality")
      VALUES (${customer.fullName}, ${customer.contactNumber}, ${customer.address}, ${customer.locality})
      ON CONFLICT ("contactNumber")
      DO UPDATE SET
        "fullName" = EXCLUDED."fullName",
        "address" = EXCLUDED."address",
        "locality" = EXCLUDED."locality",
        "updatedAt" = CURRENT_TIMESTAMP
      RETURNING "id", "fullName", "contactNumber", "address", "locality", "createdAt", "updatedAt"
    `;

  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

async function attachBookingToCustomer(prisma, bookingId, userId) {
  await prisma.$executeRaw`UPDATE "Booking" SET "userId" = ${userId} WHERE "id" = ${bookingId}`;
}

module.exports = {
  authenticateAdmin,
  getAdminCredentials,
  getAuthSession,
  ensureCustomerAuthSchema,
  getTokenFromRequest,
  signJwt,
  normalizeBookingStatus,
  normalizeExistingBookingStatuses,
  verifyJwt,
  upsertCustomerAccount,
  attachBookingToCustomer,
};
