"use client";

import { io } from "socket.io-client";
import { ADMIN_AUTH_STORAGE_KEY, readStoredAuthToken } from "@/lib/session";

const GUEST_STORAGE_KEY = "townneed-support-guest";
const ADMIN_SUPPORT_STORAGE_KEY = "townneed-support-admin";

export function getSupportApiBase() {
  let apiBase = process.env.NEXT_PUBLIC_SUPPORT_API_BASE?.trim();

  if (!apiBase) {
    throw new Error("NEXT_PUBLIC_SUPPORT_API_BASE is not configured in .env");
  }

  if (typeof window !== "undefined" && window.location.protocol === "https:" && apiBase.startsWith("http://")) {
    apiBase = `https://${apiBase.slice("http://".length)}`;
  }

  return apiBase.replace(/\/+$/, "");
}

export function resolveSupportAssetUrl(assetPath) {
  const value = String(assetPath || "");
  if (!value || /^https?:\/\//i.test(value)) return value;
  return `${getSupportApiBase()}${value.startsWith("/") ? value : `/${value}`}`;
}

function readJson(storageKey) {
  try {
    return JSON.parse(window.localStorage.getItem(storageKey) || "null");
  } catch (_error) {
    return null;
  }
}

export async function ensureGuestAuth() {
  if (typeof window === "undefined") return null;

  const stored = readJson(GUEST_STORAGE_KEY);

  const response = await fetch(`${getSupportApiBase()}/api/support/auth/guest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ guestId: stored?.guestId || null }),
  });

  const data = await response.json();
  window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(data));
  return data;
}

export async function ensureAdminAuth() {
  if (typeof window === "undefined") return null;

  const adminToken = readStoredAuthToken(ADMIN_AUTH_STORAGE_KEY);
  if (!adminToken) {
    return null;
  }

  const response = await fetch(`${getSupportApiBase()}/api/support/auth/admin`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ adminToken }),
  });

  if (!response.ok) {
    return null;
  }

  const data = await response.json();
  window.localStorage.setItem(ADMIN_SUPPORT_STORAGE_KEY, JSON.stringify(data));
  return data;
}

export async function supportFetch(path, options = {}, token) {
  const response = await fetch(`${getSupportApiBase()}${path}`, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`,
    },
  });

  const payload = await response.json();

  if (!response.ok) {
    const error = new Error(payload?.error || "Request failed");
    error.status = response.status;
    throw error;
  }

  return payload;
}

export function connectSupportSocket(token) {
  return io(getSupportApiBase(), {
    path: "/api/support/socket",
    auth: { token },
  });
}

export const TICKET_CATEGORIES = [
  "Booking Issue",
  "Vendor Issue",
  "Payment Issue",
  "Cancellation",
  "Reschedule",
  "Technical Issue",
  "Complaint",
  "Suggestion",
  "Other",
];

export const TICKET_PRIORITIES = ["Low", "Medium", "High", "Urgent"];
export const TICKET_STATUSES = ["Open", "In Progress", "Waiting for Customer", "Resolved", "Closed"];
