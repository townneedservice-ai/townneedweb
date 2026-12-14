"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { CUSTOMER_AUTH_STORAGE_KEY, readStoredAuthToken } from "@/lib/session";

export default function UserLoginPage() {
  const router = useRouter();
  const [contactNumber, setContactNumber] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const token = readStoredAuthToken(CUSTOMER_AUTH_STORAGE_KEY);
    if (token) {
      router.replace("/");
    }
  }, [router]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const normalizedContactNumber = contactNumber.replace(/\D/g, "");
    setError("");

    if (!/^\d{10}$/.test(normalizedContactNumber)) {
      setError("Enter a valid 10-digit phone number.");
      return;
    }

    setLoading(true);

    try {
      const response = await apiFetch("/api/v1/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ contactNumber: normalizedContactNumber }),
      });

      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "Unable to login. Please try again.");
        return;
      }

      window.sessionStorage.setItem(
        "townneed-auth",
        JSON.stringify({
          token: result.token,
          user: result.data,
        })
      );

      router.replace("/");
    } catch (_error) {
      setError("Unable to login. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="grid min-h-screen place-items-center bg-[radial-gradient(900px_420px_at_20%_0%,rgba(30,158,90,0.12),transparent_60%),linear-gradient(180deg,#F7F8F5_0%,#FFFFFF_100%)] px-5 py-12">
      <div className="w-full max-w-[440px] rounded-[26px] border border-tn-border bg-white p-6 shadow-[0_30px_70px_rgba(13,42,74,0.12)]">
        <div className="inline-flex items-center gap-2 rounded-full border border-tn-blue-tint-2 bg-tn-blue-tint px-3 py-1 text-[12px] font-semibold text-tn-blue-deep">
          Customer login
        </div>
        <h1 className="mt-4 text-[30px] font-bold leading-tight text-tn-blue-deep">Login with your phone number</h1>
        <p className="mt-2 text-[14px] text-tn-muted">Enter your mobile number to access bookings and profile.</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Phone number</label>
            <input
              type="tel"
              inputMode="numeric"
              value={contactNumber}
              onChange={(event) => setContactNumber(event.target.value.replace(/[^0-9]/g, "").slice(0, 10))}
              minLength={10}
              maxLength={10}
              pattern="[0-9]{10}"
              required
              className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
              placeholder="Enter phone number"
              autoComplete="tel"
            />
          </div>

          {error ? <div className="rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">{error}</div> : null}

          <button type="submit" disabled={loading} className="tn-btn tn-btn-primary w-full py-3">
            {loading ? "Logging in..." : "Login"}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-between text-[13px] text-tn-muted">
          <Link href="/services" className="font-semibold text-tn-blue-deep">
            Book a service
          </Link>
          <Link href="/" className="font-semibold text-tn-blue-deep">
            Back home
          </Link>
        </div>
      </div>
    </main>
  );
}
