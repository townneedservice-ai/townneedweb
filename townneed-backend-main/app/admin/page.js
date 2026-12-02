"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { ADMIN_AUTH_COOKIE, ADMIN_AUTH_STORAGE_KEY, readStoredAuthToken, setBrowserCookie } from "@/lib/session";

export default function AdminIndexPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const token = readStoredAuthToken(ADMIN_AUTH_STORAGE_KEY);
    if (token) {
      router.replace("/admin/dashboard");
    }
  }, [router]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await apiFetch("/api/v1/admin/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "Unable to login");
        return;
      }

      window.sessionStorage.setItem(
        "admin-auth",
        JSON.stringify({
          token: result.token,
          user: result.data,
        })
      );
      setBrowserCookie(ADMIN_AUTH_COOKIE, result.token);

      router.replace("/admin/dashboard");
    } catch (_error) {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="grid min-h-screen place-items-center bg-[radial-gradient(900px_420px_at_20%_0%,rgba(30,158,90,0.12),transparent_60%),linear-gradient(180deg,#F7F8F5_0%,#FFFFFF_100%)] px-5 py-12">
      <div className="w-full max-w-[440px] rounded-[26px] border border-tn-border bg-white p-6 shadow-[0_30px_70px_rgba(13,42,74,0.12)]">
        <img src="/logo.png" alt="TownNeed" className="h-8 w-auto" />
        <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-tn-blue-tint-2 bg-tn-blue-tint px-3 py-1 text-[12px] font-semibold text-tn-blue-deep">
          Admin login
        </div>
        <h1 className="mt-4 text-[30px] font-bold leading-tight text-tn-blue-deep">Sign in to TownNeed Admin</h1>
        <p className="mt-2 text-[14px] text-tn-muted">Use your admin email and password to access the dashboard.</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Email</label>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
              placeholder="Enter admin email"
              autoComplete="email"
            />
          </div>

          <div>
            <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Password</label>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
              placeholder="Enter admin password"
              autoComplete="current-password"
            />
          </div>

          {error ? <div className="rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">{error}</div> : null}

          <button type="submit" disabled={loading} className="tn-btn tn-btn-primary w-full py-3">
            {loading ? "Signing in..." : "Login"}
          </button>
        </form>
      </div>
    </main>
  );
}
