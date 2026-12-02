const CUSTOMER_AUTH_STORAGE_KEY = "townneed-auth";
const ADMIN_AUTH_STORAGE_KEY = "admin-auth";
const CUSTOMER_AUTH_COOKIE = "townneed-auth-token";
const ADMIN_AUTH_COOKIE = "admin-auth-token";

function decodeBase64Url(value) {
  const input = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = input.padEnd(Math.ceil(input.length / 4) * 4, "=");

  if (typeof atob === "function") {
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));

    if (typeof TextDecoder === "function") {
      return new TextDecoder("utf-8").decode(bytes);
    }

    let output = "";
    for (let index = 0; index < bytes.length; index += 1) {
      output += String.fromCharCode(bytes[index]);
    }
    return output;
  }

  return Buffer.from(padded, "base64").toString("utf8");
}

function readStoredAuthToken(storageKey) {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.sessionStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed?.token) {
      return parsed.token;
    }
  } catch (_error) {
    // Fall through to cookie-based lookup.
  }

  const cookieName =
    storageKey === CUSTOMER_AUTH_STORAGE_KEY
      ? CUSTOMER_AUTH_COOKIE
      : storageKey === ADMIN_AUTH_STORAGE_KEY
        ? ADMIN_AUTH_COOKIE
        : null;

  if (!cookieName) {
    return null;
  }

  const cookie = document.cookie
    .split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${cookieName}=`));

  if (!cookie) {
    return null;
  }

  return decodeURIComponent(cookie.slice(cookieName.length + 1));
}

function decodeJwtPayload(token) {
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 3) {
      return null;
    }

    return JSON.parse(decodeBase64Url(parts[1]));
  } catch (_error) {
    return null;
  }
}

function setBrowserCookie(name, value, maxAgeSeconds = 60 * 60 * 24 * 7) {
  if (typeof document === "undefined") {
    return;
  }

  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax`;
}

function clearBrowserCookie(name) {
  if (typeof document === "undefined") {
    return;
  }

  document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
}

function getServerCookieToken(cookieStore, cookieNames) {
  for (const name of cookieNames) {
    const cookie = cookieStore?.get?.(name);
    if (cookie?.value) {
      return cookie.value;
    }
  }

  return null;
}

export {
  ADMIN_AUTH_COOKIE,
  ADMIN_AUTH_STORAGE_KEY,
  CUSTOMER_AUTH_COOKIE,
  CUSTOMER_AUTH_STORAGE_KEY,
  clearBrowserCookie,
  decodeJwtPayload,
  getServerCookieToken,
  readStoredAuthToken,
  setBrowserCookie,
};
