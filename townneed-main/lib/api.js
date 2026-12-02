import { ADMIN_AUTH_STORAGE_KEY, CUSTOMER_AUTH_STORAGE_KEY, readStoredAuthToken } from "@/lib/session";

export function getApiBase() {
  let apiBase = process.env.NEXT_PUBLIC_API_BASE?.trim();

  if (!apiBase) {
    throw new Error("NEXT_PUBLIC_API_BASE is not configured in .env");
  }

  if (typeof window !== "undefined" && window.location.protocol === "https:" && apiBase.startsWith("http://")) {
    apiBase = `https://${apiBase.slice("http://".length)}`;
  }

  return apiBase.replace(/\/+$/, "");
}

function getAuthTokenForPath(path) {
  const target = String(path || "");
  const prefersAdmin =
    target.startsWith("/api/v1/admin/") || /\/api\/v1\/bookings\/[^/]+\/(assign|status)$/.test(target);

  if (prefersAdmin) {
    return readStoredAuthToken(ADMIN_AUTH_STORAGE_KEY) || readStoredAuthToken(CUSTOMER_AUTH_STORAGE_KEY);
  }

  return readStoredAuthToken(CUSTOMER_AUTH_STORAGE_KEY) || readStoredAuthToken(ADMIN_AUTH_STORAGE_KEY);
}

export async function apiFetch(path, options = {}) {
  const headers = new Headers(options.headers || {});

  if (!headers.has("authorization")) {
    const token = getAuthTokenForPath(path);
    if (token) {
      headers.set("authorization", `Bearer ${token}`);
    }
  }

  return fetch(`${getApiBase()}${path}`, {
    cache: "no-store",
    ...options,
    headers,
    signal: options.signal || AbortSignal.timeout(6000),
  });
}

export async function apiJson(path, options = {}) {
  const response = await apiFetch(path, options);
  const payload = await response.json();

  if (!response.ok) {
    const error = new Error(payload?.error || "Request failed");
    error.status = response.status;
    error.payload = payload;
    throw error;
  }

  return payload;
}

export function apiUpload(path, file, { onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append("file", file);

    xhr.open("POST", `${getApiBase()}${path}`);

    const token = getAuthTokenForPath(path);
    if (token) {
      xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    }

    xhr.upload.onprogress = (event) => {
      if (onProgress && event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      let payload = null;
      try {
        payload = JSON.parse(xhr.responseText);
      } catch (_error) {
        payload = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(payload || {});
      } else {
        const error = new Error(payload?.error || "Upload failed");
        error.status = xhr.status;
        error.payload = payload;
        reject(error);
      }
    };

    xhr.onerror = () => {
      const error = new Error("Upload failed");
      error.status = 0;
      reject(error);
    };

    xhr.send(formData);
  });
}
