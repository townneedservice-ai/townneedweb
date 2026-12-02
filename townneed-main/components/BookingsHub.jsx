"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { apiJson } from "@/lib/api";

const TABS = [
  { key: "unassigned", label: "Requested" },
  { key: "assigned", label: "Assigned" },
  { key: "in_progress", label: "On the way" },
  { key: "completed", label: "Completed" },
];

function StatusPill({ status }) {
  const tone =
    status === "assigned"
      ? "border-tn-blue-tint-2 bg-tn-blue-tint text-tn-blue-deep"
      : status === "in_progress"
        ? "border-tn-amber-tint bg-tn-amber-tint text-tn-amber"
        : status === "completed"
          ? "border-tn-green-tint-2 bg-tn-green-tint text-tn-green-deep"
          : "border-tn-border bg-white text-tn-muted";

  const label =
    status === "assigned"
      ? "Assigned"
      : status === "in_progress"
        ? "On the way"
        : status === "completed"
          ? "Completed"
          : "Requested";

  return <span className={`inline-flex rounded-full border px-3 py-1 font-mono text-[11.5px] font-semibold ${tone}`}>{label}</span>;
}

function BookingCard({ item, highlight }) {
  return (
    <article
      className={`rounded-[18px] border bg-white p-4 shadow-soft ${
        highlight ? "border-tn-blue ring-2 ring-tn-blue-tint" : "border-tn-border"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-mono text-[11px] text-tn-faint">{item.reference || item.bookingId}</div>
          <h4 className="mt-1 text-[15px] font-bold text-tn-ink">{item.service}</h4>
          <div className="mt-1 text-[12.5px] text-tn-muted">
            {item.address}, {item.locality}
          </div>
        </div>
        <StatusPill status={item.status} />
      </div>

      <div className="mt-4 grid gap-2 text-[13px] text-tn-muted sm:grid-cols-2">
        <div>
          <span className="font-semibold text-tn-ink">Date:</span> {item.date}
        </div>
        <div>
          <span className="font-semibold text-tn-ink">Slot:</span> {item.slot}
        </div>
        <div>
          <span className="font-semibold text-tn-ink">Contact:</span> {item.contactNumber}
        </div>
        <div>
          <span className="font-semibold text-tn-ink">Vendor:</span> {item.vendorName || "Pending assignment"}
        </div>
      </div>

      {item.description ? <p className="mt-3 text-[13px] text-tn-muted">{item.description}</p> : null}
    </article>
  );
}

export function BookingsHub({ initialBookings = [], focusBookingId = "" }) {
  const [bookings, setBookings] = useState(initialBookings);
  const [activeTab, setActiveTab] = useState("unassigned");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadBookings() {
      setLoading(true);

      try {
        const result = await apiJson("/api/v1/bookings");
        if (active) {
          setBookings(result.data || []);
        }
      } catch (_error) {
        if (active) {
          setBookings(initialBookings);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadBookings();
    const timer = setInterval(loadBookings, 5000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [initialBookings]);

  const grouped = useMemo(() => {
    return bookings.reduce(
      (acc, booking) => {
        const key = booking.status || "unassigned";
        if (!acc[key]) {
          acc[key] = [];
        }
        acc[key].push(booking);
        return acc;
      },
      { unassigned: [], assigned: [], in_progress: [], completed: [] }
    );
  }, [bookings]);

  const totalCount = bookings.length;
  const visibleItems = grouped[activeTab] || [];

  useEffect(() => {
    if (!focusBookingId) {
      return;
    }

    const focusedBooking = bookings.find(
      (item) => item.reference === focusBookingId || item.bookingId === focusBookingId
    );

    if (focusedBooking?.status) {
      setActiveTab(focusedBooking.status);
    }
  }, [focusBookingId, bookings]);

  return (
    <div className="mx-auto max-w-[960px] px-5 py-8 pb-24">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="font-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-tn-green-deep">
            Live bookings
          </div>
          <h1 className="mt-1 text-[30px] font-bold text-tn-blue-deep">My bookings</h1>
          <p className="mt-1.5 text-[14.5px] text-tn-muted">
            Your request moves into <span className="font-semibold text-tn-blue-deep">Assigned</span> as soon as the admin picks a vendor.
          </p>
        </div>
        <Link href="/services" className="tn-btn tn-btn-primary">
          Book a service
        </Link>
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          const count = grouped[tab.key]?.length || 0;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`tn-chip ${isActive ? "bg-tn-blue text-white hover:bg-tn-blue" : ""}`}
            >
              {tab.label} <span className="ml-1 rounded-full bg-white/20 px-2 py-0.5 text-[11px]">{count}</span>
            </button>
          );
        })}
        <span className="ml-auto text-[12.5px] text-tn-muted">
          {loading ? "Refreshing..." : "Auto-refreshing every 5 seconds"}
        </span>
      </div>

      <div className="mb-4 rounded-[16px] border border-tn-border bg-white px-4 py-3 text-[13px] text-tn-muted">
        Total bookings in DB: <span className="font-semibold text-tn-ink">{totalCount}</span>
      </div>

      <div className="space-y-3">
        {visibleItems.length > 0 ? (
          visibleItems.map((item) => (
            <BookingCard
              key={item.id}
              item={item}
              highlight={item.reference === focusBookingId || item.bookingId === focusBookingId}
            />
          ))
        ) : (
          <div className="rounded-[18px] border border-dashed border-tn-border bg-white p-6 text-[14px] text-tn-muted">
            No bookings in this tab yet.
          </div>
        )}
      </div>
    </div>
  );
}
