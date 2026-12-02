"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { apiJson } from "@/lib/api";

function bookingStatusLabel(status) {
  switch (status) {
    case "assigned":
      return "Assigned";
    case "in_progress":
      return "In Progress";
    case "completed":
      return "Completed";
    case "canceled":
      return "Canceled";
    default:
      return "Unassigned";
  }
}

function bookingStatusTone(status) {
  switch (status) {
    case "assigned":
      return "border-tn-blue-tint-2 bg-tn-blue-tint text-tn-blue-deep";
    case "in_progress":
      return "border-tn-amber-tint bg-tn-amber-tint text-tn-amber";
    case "completed":
      return "border-tn-green-tint-2 bg-tn-green-tint text-tn-green-deep";
    case "canceled":
      return "border-red-200 bg-red-50 text-red-700";
    default:
      return "border-tn-border bg-white text-tn-muted";
  }
}

export function AdminCustomerDetailClient({ customerId }) {
  const [customer, setCustomer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      try {
        const result = await apiJson(`/api/v1/admin/customers/${customerId}`);
        if (active) {
          setCustomer(result.data);
          setError("");
        }
      } catch (loadError) {
        if (active) setError(loadError?.message || "Unable to load customer details.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [customerId]);

  return (
    <AdminShell
      title="Customer details"
      active="/admin/customers"
      action={
        <Link href="/admin/customers" className="tn-btn tn-btn-ghost py-2 text-[13px]">
          Back to customers
        </Link>
      }
    >
      {loading ? (
        <div className="rounded-[14px] border border-tn-border bg-tn-surface px-4 py-8 text-center text-[13px] text-tn-muted">Loading customer...</div>
      ) : error ? (
        <div className="rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">{error}</div>
      ) : !customer ? (
        <div className="rounded-[14px] border border-tn-border bg-tn-surface px-4 py-8 text-center text-[13px] text-tn-muted">Customer not found.</div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
          <div className="rounded-[18px] border border-tn-border bg-tn-surface p-5">
            <div className="mx-auto grid h-[100px] w-[100px] place-items-center rounded-full bg-tn-blue-tint font-display text-[26px] font-bold text-tn-blue-deep">
              {customer.fullName?.slice(0, 2).toUpperCase() || "CU"}
            </div>
            <h2 className="mt-4 text-center text-[19px] font-bold text-tn-blue-deep">{customer.fullName}</h2>

            <div className="mt-5 space-y-3 border-t border-dashed border-tn-border pt-4 text-[13px]">
              <div className="flex justify-between gap-2">
                <span className="text-tn-muted">Mobile</span>
                <span className="text-right font-semibold text-tn-ink">{customer.contactNumber}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-tn-muted">Address</span>
                <span className="text-right font-semibold text-tn-ink">{customer.address}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-tn-muted">Locality</span>
                <span className="text-right font-semibold text-tn-ink">{customer.locality}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-tn-muted">Total bookings</span>
                <span className="text-right font-semibold text-tn-blue-deep">{customer.bookings?.length || 0}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-tn-muted">Joined</span>
                <span className="text-right font-semibold text-tn-ink">
                  {new Date(customer.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-[18px] border border-tn-border bg-tn-surface p-5">
            <h3 className="text-[15px] font-bold text-tn-blue-deep">Booking history</h3>

            {!customer.bookings || customer.bookings.length === 0 ? (
              <p className="mt-3 text-[13px] text-tn-muted">This customer hasn&apos;t made any bookings yet.</p>
            ) : (
              <div className="mt-3 overflow-hidden rounded-[12px] border border-tn-border">
                <table className="w-full border-collapse text-[13px]">
                  <thead>
                    <tr className="bg-[#F8F9F6] text-left text-[11px] font-bold uppercase tracking-[0.04em] text-tn-faint">
                      {["Booking ID", "Service", "Date & Time", "Vendor", "Status"].map((heading) => (
                        <th key={heading} className="border-b border-tn-border px-3.5 py-3">
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {customer.bookings.map((booking) => (
                      <tr key={booking.id} className="border-b border-tn-border last:border-b-0">
                        <td className="px-3.5 py-3 font-mono text-[12px] text-tn-faint">{booking.reference}</td>
                        <td className="px-3.5 py-3 font-semibold text-tn-ink">{booking.serviceName || booking.service}</td>
                        <td className="px-3.5 py-3 text-tn-muted">
                          {booking.date}, {booking.slot}
                        </td>
                        <td className="px-3.5 py-3 text-tn-muted">{booking.vendorName || "Pending assignment"}</td>
                        <td className="px-3.5 py-3">
                          <span className={`whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold ${bookingStatusTone(booking.status)}`}>
                            {bookingStatusLabel(booking.status)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </AdminShell>
  );
}
