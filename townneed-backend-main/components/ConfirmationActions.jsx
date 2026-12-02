"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiJson } from "@/lib/api";

const CANCEL_HIDDEN_STATUSES = ["in_progress", "completed", "canceled"];

export function ConfirmationActions({ bookingId, status, service, vendorName, customerName, contactNumber }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const canCancel = !CANCEL_HIDDEN_STATUSES.includes(status);

  const handleCancel = async () => {
    if (!bookingId || !canCancel) return;

    const confirmed = window.confirm("Are you sure you want to cancel this booking?");
    if (!confirmed) return;

    setLoading(true);
    setError("");

    try {
      await apiJson(`/api/v1/bookings/${encodeURIComponent(bookingId)}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "canceled" }),
      });
      router.refresh();
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        setError("We couldn't cancel this automatically right now. Please call or WhatsApp our support team and we'll cancel it for you.");
      } else {
        setError(err?.message || "Unable to cancel booking. Please contact support.");
      }
    } finally {
      setLoading(false);
    }
  };

  const supportParams = new URLSearchParams();
  if (bookingId) supportParams.set("bookingId", bookingId);
  if (service) supportParams.set("service", service);
  if (vendorName) supportParams.set("vendorName", vendorName);
  if (customerName) supportParams.set("customerName", customerName);
  if (contactNumber) supportParams.set("contactNumber", contactNumber);

  return (
    <div className="mt-5">
      <div className="flex gap-3">
        <Link href={`/support/new?${supportParams.toString()}`} className="tn-btn tn-btn-ghost flex-1">
          Need Help? Raise Ticket
        </Link>
        {canCancel ? (
          <button
            type="button"
            onClick={handleCancel}
            disabled={!bookingId || loading}
            className="tn-btn tn-btn-primary flex-1 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Cancelling..." : "Cancel booking"}
          </button>
        ) : null}
      </div>
      {error ? <p className="mt-2 text-[13px] font-semibold text-tn-red">{error}</p> : null}
    </div>
  );
}
