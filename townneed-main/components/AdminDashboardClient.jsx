"use client";

import { useEffect, useMemo, useState } from "react";
import { apiJson } from "@/lib/api";

const TAB_CONFIG = [
  { key: "unassigned", label: "Unassigned" },
  { key: "assigned", label: "Assigned" },
  { key: "in_progress", label: "In Progress" },
  { key: "completed", label: "Completed" },
  { key: "canceled", label: "Canceled" },
];

function Badge({ tone, children }) {
  const classes =
    tone === "high"
      ? "bg-tn-red-tint text-tn-red"
      : tone === "normal"
        ? "bg-tn-blue-tint text-tn-blue-deep"
        : "bg-tn-green-tint text-tn-green-deep";

  return (
    <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide ${classes}`}>
      {children}
    </span>
  );
}

function StatCard({ value, label, tone }) {
  return (
    <div className="min-w-[150px] flex-1 rounded-[14px] border border-tn-border bg-tn-surface px-4 py-3.5">
      <b className={`block font-mono text-[22px] ${tone === "warn" ? "text-tn-amber" : tone === "good" ? "text-tn-green-deep" : "text-tn-blue-deep"}`}>
        {value}
      </b>
      <span className="text-[12px] font-semibold text-tn-muted">{label}</span>
    </div>
  );
}

function VendorPick({ initials, name, meta, busy, selected, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-[8px] border p-3 text-left transition-colors ${
        selected ? "border-tn-blue bg-tn-blue-tint" : "border-tn-border hover:border-tn-blue hover:bg-tn-blue-tint"
      }`}
    >
      <div className="grid h-[38px] w-[38px] place-items-center rounded-full bg-tn-blue-tint font-display text-[13px] font-bold text-tn-blue-deep">
        {initials}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] font-semibold text-tn-ink">{name}</div>
        <div className="text-[12px] text-tn-muted">{meta}</div>
      </div>
      <span
        className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold ${
          busy ? "border border-tn-amber-tint bg-tn-amber-tint text-tn-amber" : "border border-tn-green-tint-2 bg-tn-green-tint text-tn-green-deep"
        }`}
      >
        {busy ? "Busy" : "Online"}
      </span>
    </button>
  );
}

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

function toBoardCard(booking) {
  if (!booking) {
    return null;
  }

  return {
    id: booking.reference || booking.bookingId || String(booking.id),
    service: booking.service,
    customer: booking.customerName,
    zone: booking.locality,
    urgency: booking.urgency === "urgent" ? "Urgent" : "Normal",
    time: booking.status === "completed" ? "Completed" : booking.date && booking.slot ? `${booking.date}, ${booking.slot}` : booking.slot || booking.date || "",
    distance: "TBD",
    vendor: booking.vendorName || null,
    note: booking.description || null,
    status: booking.status,
  };
}

function BookingCard({
  card,
  activeTab,
  onConfirmAssignment,
  onStatusChange,
  pendingBookingId,
  pendingAction,
}) {
  const isPending = pendingBookingId === card.id;
  const currentStatus = card.status || activeTab;
  const showStatusSelect = activeTab === "in_progress";
  const showConfirmAction = activeTab === "unassigned" || activeTab === "assigned";
  const vendorLabel = card.vendor || "Pending assignment";

  return (
    <article className="rounded-[8px] border border-tn-border bg-tn-surface p-3.5 shadow-soft">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-mono text-[11px] text-tn-faint">{card.id}</div>
          <h5 className="mt-1 text-[13.5px]">{card.service}</h5>
          <div className="text-[12px] text-tn-muted">
            {card.customer} - {card.zone}
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <Badge tone={card.urgency === "Urgent" ? "high" : "normal"}>{card.urgency}</Badge>
          <span className={`rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold ${bookingStatusTone(currentStatus)}`}>
            {bookingStatusLabel(currentStatus)}
          </span>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2 text-[11.5px] text-tn-faint">
        <span>{card.time}</span>
        {card.note ? <span>{card.note}</span> : null}
      </div>

      <div className="mt-3 flex flex-wrap gap-2 text-[11.5px] text-tn-muted">
        <span>Vendor: {vendorLabel}</span>
      </div>

      {showConfirmAction ? (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => onConfirmAssignment(card)}
            disabled={isPending}
            className="tn-btn tn-btn-primary w-full py-2 text-[13px] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isPending && pendingAction === "confirm" ? "Confirming..." : "Confirm Assignment"}
          </button>
        </div>
      ) : null}

      {showStatusSelect ? (
        <div className="mt-3">
          <label className="mb-1 block text-[12px] font-semibold text-tn-ink">Update status</label>
          <select
            value={currentStatus}
            disabled={isPending}
            onChange={(event) => onStatusChange(card, event.target.value)}
            className="w-full rounded-[10px] border border-tn-border bg-white px-3 py-2.5 text-[13px] text-tn-ink outline-none transition-colors focus:border-tn-blue disabled:cursor-not-allowed disabled:opacity-70"
          >
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="canceled">Canceled</option>
          </select>
        </div>
      ) : null}
    </article>
  );
}

function AssignmentModal({
  open,
  bookingLabel,
  vendors,
  loadingVendors,
  selectedVendorId,
  setSelectedVendorId,
  assignError,
  selectedVendor,
  assigning,
  onClose,
  onConfirm,
}) {
  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-tn-blue-deep/35 p-5 backdrop-blur-[2px]">
      <div className="w-full max-w-[440px] rounded-[22px] bg-tn-surface p-6 shadow-deep">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-[17px]">Confirm assignment</h3>
          <button type="button" onClick={onClose} className="text-[18px] text-tn-muted">
            x
          </button>
        </div>
        <p className="mb-4 text-[12.5px] text-tn-muted">{bookingLabel}</p>

        <div className="space-y-2">
          {loadingVendors ? (
            <div className="rounded-[10px] border border-dashed border-tn-border p-4 text-[13px] text-tn-muted">
              Loading available vendors...
            </div>
          ) : null}

          {!loadingVendors && vendors.length === 0 ? (
            <div className="rounded-[10px] border border-dashed border-tn-border p-4 text-[13px] text-tn-muted">
              No vendors found.
            </div>
          ) : null}

          {vendors.map((vendor) => (
            <VendorPick
              key={vendor.id}
              initials={vendor.badge}
              name={vendor.name}
              meta={`${vendor.rating} - ${Number(vendor.distanceKm).toFixed(1)} km - ${vendor.status === "busy" ? "Busy" : "Free now"}`}
              busy={vendor.status === "busy"}
              selected={String(selectedVendorId) === String(vendor.id)}
              onClick={() => setSelectedVendorId(String(vendor.id))}
            />
          ))}
        </div>

        {assignError ? (
          <div className="mt-3 rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">
            {assignError}
          </div>
        ) : null}

        {selectedVendor ? (
          <div className="mt-3 rounded-[12px] border border-tn-green-tint-2 bg-tn-green-tint px-4 py-3 text-[13px] text-tn-green-deep">
            Assigning to <span className="font-semibold">{selectedVendor.name}</span>
          </div>
        ) : null}

        <button
          type="button"
          onClick={onConfirm}
          disabled={assigning}
          className="tn-btn tn-btn-accent mt-3 w-full disabled:cursor-not-allowed disabled:opacity-70"
        >
          {assigning ? "Confirming..." : "Confirm assignment"}
        </button>
      </div>
    </div>
  );
}

export function AdminDashboardClient({
  stats,
  counts,
  unassigned = [],
  assigned = [],
  progress = [],
  completed = [],
  canceled = [],
}) {
  const [activeTab, setActiveTab] = useState("unassigned");
  const [bookingsByStatus, setBookingsByStatus] = useState({
    unassigned,
    assigned,
    in_progress: progress,
    completed,
    canceled,
  });
  const [open, setOpen] = useState(false);
  const [bookingLabel, setBookingLabel] = useState("Booking");
  const [bookingRef, setBookingRef] = useState(null);
  const [vendors, setVendors] = useState([]);
  const [selectedVendorId, setSelectedVendorId] = useState("");
  const [loadingVendors, setLoadingVendors] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [pendingBookingId, setPendingBookingId] = useState(null);
  const [pendingAction, setPendingAction] = useState("");
  const [assignError, setAssignError] = useState("");
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    setBookingsByStatus({
      unassigned,
      assigned,
      in_progress: progress,
      completed,
      canceled,
    });
  }, [unassigned, assigned, progress, completed, canceled]);

  const applyDashboardPayload = (payload) => {
    if (!payload) {
      return;
    }

    setBookingsByStatus({
      unassigned: payload.unassigned || [],
      assigned: payload.assigned || [],
      in_progress: payload.inProgress || payload.in_progress || [],
      completed: payload.completed || [],
      canceled: payload.canceled || [],
    });
  };

  const refreshDashboard = async () => {
    try {
      const result = await apiJson("/api/v1/admin/dashboard");
      applyDashboardPayload(result.data);
    } catch (_error) {
      // Keep the optimistic local state if the refresh fails.
    }
  };

  useEffect(() => {
    if (!feedback) {
      return undefined;
    }

    const timer = setTimeout(() => {
      setFeedback(null);
    }, 4000);

    return () => clearTimeout(timer);
  }, [feedback]);

  const totals = useMemo(
    () => ({
      unassigned: bookingsByStatus.unassigned.length || counts?.unassigned || 0,
      assigned: bookingsByStatus.assigned.length || counts?.assigned || 0,
      in_progress: bookingsByStatus.in_progress.length || counts?.in_progress || 0,
      completed: bookingsByStatus.completed.length || counts?.completed || 0,
      canceled: bookingsByStatus.canceled.length || counts?.canceled || 0,
    }),
    [bookingsByStatus, counts]
  );

  const statsWithLiveCounts = useMemo(() => {
    const liveBookingCounts = [totals.unassigned, totals.assigned, totals.in_progress, totals.completed];
    return stats.map((item, index) => (index < liveBookingCounts.length ? { ...item, value: String(liveBookingCounts[index]) } : item));
  }, [stats, totals]);

  const visibleCards = bookingsByStatus[activeTab] || [];

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    let active = true;

    async function loadVendors() {
      setLoadingVendors(true);
      setAssignError("");

      try {
        const result = await apiJson("/api/v1/vendors");
        if (!active) {
          return;
        }

        const list = result.data || [];
        setVendors(list);
        setSelectedVendorId((current) => current || (list[0] ? String(list[0].id) : ""));
      } catch (_error) {
        if (active) {
          setAssignError("Unable to load vendors right now.");
        }
      } finally {
        if (active) {
          setLoadingVendors(false);
        }
      }
    }

    loadVendors();

    return () => {
      active = false;
    };
  }, [open]);

  const updateBookings = (updatedBooking) => {
    if (!updatedBooking) {
      return;
    }

    const nextCard = toBoardCard(updatedBooking);
    if (!nextCard) {
      return;
    }

    const candidateIds = new Set([
      String(updatedBooking.id || ""),
      String(updatedBooking.bookingId || ""),
      String(updatedBooking.reference || ""),
      String(nextCard.id || ""),
    ]);

    setBookingsByStatus((current) => {
      const next = {
        unassigned: current.unassigned.filter((item) => !candidateIds.has(String(item.id))),
        assigned: current.assigned.filter((item) => !candidateIds.has(String(item.id))),
        in_progress: current.in_progress.filter((item) => !candidateIds.has(String(item.id))),
        completed: current.completed.filter((item) => !candidateIds.has(String(item.id))),
        canceled: current.canceled.filter((item) => !candidateIds.has(String(item.id))),
      };

      const targetStatus = nextCard.status || "unassigned";
      if (next[targetStatus]) {
        next[targetStatus] = [nextCard, ...next[targetStatus]];
      }

      return next;
    });
  };

  const openAssignmentModal = (card) => {
    setBookingLabel(`${card.id} - ${card.service} - ${card.customer}`);
    setBookingRef(card.id);
    setSelectedVendorId("");
    setAssignError("");
    setOpen(true);
  };

  const closeAssignmentModal = () => {
    setOpen(false);
    setBookingRef(null);
    setSelectedVendorId("");
    setAssignError("");
  };

  const handleConfirmAssignment = async () => {
    if (!bookingRef || !selectedVendorId) {
      setAssignError("Please choose a vendor first.");
      return;
    }

    if (assigning || pendingBookingId) {
      return;
    }

    setAssignError("");
    setAssigning(true);
    setPendingBookingId(bookingRef);
    setPendingAction("confirm");

    try {
      const result = await apiJson(`/api/v1/bookings/${encodeURIComponent(bookingRef)}/assign`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          vendorId: Number(selectedVendorId),
        }),
      });

      updateBookings(result.data);
      await refreshDashboard();
      setFeedback({
        type: "success",
        message: "Assignment confirmed and moved to In Progress.",
      });
      closeAssignmentModal();
    } catch (error) {
      const message = error?.message || "Unable to confirm assignment.";
      setAssignError(message);
      setFeedback({
        type: "error",
        message,
      });
    } finally {
      setAssigning(false);
      setPendingBookingId(null);
      setPendingAction("");
    }
  };

  const handleStatusChange = async (card, nextStatus) => {
    if (!card?.id || !nextStatus || nextStatus === card.status) {
      return;
    }

    if (assigning || pendingBookingId) {
      return;
    }

    if (nextStatus === "completed" || nextStatus === "canceled") {
      const label = nextStatus === "completed" ? "Completed" : "Canceled";
      const confirmed = window.confirm(`Mark ${card.id} as ${label}?`);
      if (!confirmed) {
        return;
      }
    }

    setPendingBookingId(card.id);
    setPendingAction("status");
    setFeedback(null);

    try {
      const result = await apiJson(`/api/v1/bookings/${encodeURIComponent(card.id)}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          status: nextStatus,
        }),
      });

      updateBookings(result.data);
      await refreshDashboard();
      setFeedback({
        type: "success",
        message:
          nextStatus === "completed"
            ? "Booking marked as Completed."
            : nextStatus === "canceled"
              ? "Booking marked as Canceled."
              : "Booking moved to In Progress.",
      });
    } catch (error) {
      const message = error?.message || "Unable to update booking status.";
      setFeedback({
        type: "error",
        message,
      });
    } finally {
      setPendingBookingId(null);
      setPendingAction("");
    }
  };

  return (
    <>
      <div className="mb-6 flex flex-wrap gap-3">
        {statsWithLiveCounts.map((item) => (
          <StatCard key={item.label} value={item.value} label={item.label} tone={item.tone} />
        ))}
      </div>

      <div className="rounded-[14px] bg-[#EFF1EC] p-3">
        <div className="mb-3 flex flex-wrap gap-2">
          {TAB_CONFIG.map((tab) => {
            const isActive = activeTab === tab.key;
            const count = totals[tab.key] ?? 0;

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`rounded-full border px-3 py-2 text-[12.5px] font-bold uppercase tracking-wide transition-colors ${
                  isActive ? "border-tn-blue bg-tn-blue text-white" : "border-tn-border bg-white text-tn-muted hover:border-tn-blue hover:text-tn-blue-deep"
                }`}
              >
                {tab.label} <span className="ml-1 rounded-full bg-white/20 px-2 py-0.5 font-mono text-[11px]">{count}</span>
              </button>
            );
          })}
        </div>

        {feedback ? (
          <div
            className={`mb-3 rounded-[12px] px-4 py-3 text-[13px] ${
              feedback.type === "success"
                ? "border border-tn-green-tint-2 bg-tn-green-tint text-tn-green-deep"
                : "border border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {feedback.message}
          </div>
        ) : null}

        <section className="rounded-[14px] border border-tn-border bg-tn-surface p-3">
          <div className="flex items-center justify-between px-1 pb-3 text-[12.5px] font-bold uppercase tracking-wide text-tn-muted">
            <span>{TAB_CONFIG.find((tab) => tab.key === activeTab)?.label || "Bookings"}</span>
            <span className="rounded-full bg-tn-surface px-2 py-0.5 font-mono text-[11.5px] text-tn-ink">{visibleCards.length}</span>
          </div>

          <div className="space-y-2">
            {visibleCards.length > 0 ? (
              visibleCards.map((card) => (
                <BookingCard
                  key={card.id}
                  card={card}
                  activeTab={activeTab}
                  onConfirmAssignment={openAssignmentModal}
                  onStatusChange={handleStatusChange}
                  pendingBookingId={pendingBookingId}
                  pendingAction={pendingAction}
                />
              ))
            ) : (
              <div className="rounded-[10px] border border-dashed border-tn-border bg-white p-4 text-[13px] text-tn-muted">
                No bookings in this tab yet.
              </div>
            )}
          </div>
        </section>
      </div>

      <AssignmentModal
        open={open}
        bookingLabel={bookingLabel}
        vendors={vendors}
        loadingVendors={loadingVendors}
        selectedVendorId={selectedVendorId}
        setSelectedVendorId={setSelectedVendorId}
        assignError={assignError}
        selectedVendor={vendors.find((item) => String(item.id) === String(selectedVendorId))}
        assigning={assigning}
        onClose={closeAssignmentModal}
        onConfirm={handleConfirmAssignment}
      />
    </>
  );
}
