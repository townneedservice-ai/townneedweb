"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { CustomerChrome } from "@/components/CustomerChrome";
import { TicketChat } from "@/components/TicketChat";
import { connectSupportSocket, ensureGuestAuth, supportFetch } from "@/lib/supportClient";

function StatusBadge({ status }) {
  const tone =
    status === "Open"
      ? "border-tn-blue-tint-2 bg-tn-blue-tint text-tn-blue-deep"
      : status === "In Progress"
        ? "border-tn-amber-tint bg-tn-amber-tint text-tn-amber"
        : status === "Waiting for Customer"
          ? "border-tn-border bg-tn-bg text-tn-muted"
          : status === "Resolved"
            ? "border-tn-green-tint-2 bg-tn-green-tint text-tn-green-deep"
            : "border-tn-border bg-tn-bg text-tn-faint";

  return <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold ${tone}`}>{status}</span>;
}

function PriorityBadge({ priority }) {
  const tone =
    priority === "Urgent"
      ? "text-red-600"
      : priority === "High"
        ? "text-tn-amber"
        : priority === "Medium"
          ? "text-tn-blue-deep"
          : "text-tn-muted";

  return <span className={`text-[11.5px] font-bold ${tone}`}>{priority}</span>;
}

function StatusTimeline({ history }) {
  if (!history?.length) return null;

  return (
    <div className="mt-5 border-t border-dashed border-tn-border pt-4">
      <div className="mb-3 text-[11.5px] font-bold uppercase tracking-wide text-tn-faint">Status timeline</div>
      <div className="space-y-3">
        {history.map((entry, index) => (
          <div key={entry.id} className="flex items-start gap-3 text-[12.5px]">
            <div className="mt-1 flex flex-col items-center">
              <span className={`h-2 w-2 rounded-full ${index === history.length - 1 ? "bg-tn-green" : "bg-tn-border"}`} />
              {index < history.length - 1 ? <span className="mt-0.5 h-6 w-px bg-tn-border" /> : null}
            </div>
            <div>
              <div className="font-semibold text-tn-ink">
                {entry.old_status ? `${entry.old_status} -> ${entry.new_status}` : entry.new_status}
              </div>
              <div className="text-tn-faint">
                {entry.changed_by} - {new Date(entry.changed_at).toLocaleString("en-IN")}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TicketDetailContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const ticketId = params.id;

  const [guestToken, setGuestToken] = useState(null);
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCreatedBanner, setShowCreatedBanner] = useState(searchParams.get("created") === "1");

  useEffect(() => {
    let active = true;

    ensureGuestAuth()
      .then(async (auth) => {
        if (!active || !auth) return;
        setGuestToken(auth.token);

        try {
          const result = await supportFetch(`/api/support/tickets/${encodeURIComponent(ticketId)}`, {}, auth.token);
          if (active) setTicket(result.data);
        } catch (fetchError) {
          if (active) setError(fetchError.message || "Unable to load this ticket.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [ticketId]);

  useEffect(() => {
    if (!showCreatedBanner) return undefined;
    const timer = setTimeout(() => setShowCreatedBanner(false), 5000);
    return () => clearTimeout(timer);
  }, [showCreatedBanner]);

  useEffect(() => {
    if (!guestToken || !ticketId) return undefined;

    const socket = connectSupportSocket(guestToken);

    socket.on("connect", () => {
      socket.emit("join:ticket", { ticketId });
    });

    socket.on("ticket:updated", (updated) => {
      if (updated.id !== ticketId) return;
      setTicket((current) => (current ? { ...current, ...updated } : updated));
    });

    return () => socket.disconnect();
  }, [guestToken, ticketId]);

  if (loading) {
    return (
      <CustomerChrome active="support">
        <main className="tn-container py-10 pb-24">
          <div className="rounded-[24px] border border-tn-border bg-white p-10 text-center text-[13.5px] text-tn-muted shadow-soft">
            Loading ticket...
          </div>
        </main>
      </CustomerChrome>
    );
  }

  if (error || !ticket) {
    return (
      <CustomerChrome active="support">
        <main className="tn-container py-10 pb-24">
          <div className="rounded-[24px] border border-red-200 bg-red-50 p-10 text-center text-[13.5px] text-red-700 shadow-soft">
            {error || "Ticket not found."}
          </div>
          <div className="mt-4 text-center">
            <Link href="/support" className="text-[13px] font-semibold text-tn-blue-deep">
              &larr; Back to all tickets
            </Link>
          </div>
        </main>
      </CustomerChrome>
    );
  }

  return (
    <CustomerChrome active="support">
      <main className="tn-container py-10 pb-24">
        <Link href="/support" className="text-[13px] font-semibold text-tn-blue-deep">
          &larr; Back to all tickets
        </Link>

        {showCreatedBanner ? (
          <div className="mt-4 rounded-[14px] border border-tn-green-tint-2 bg-tn-green-tint px-4 py-3 text-[13px] font-semibold text-tn-green-deep">
            Ticket raised successfully - {ticket.id}. Our support team will get back to you shortly.
          </div>
        ) : null}

        <h1 className="mt-4 font-display text-[28px] font-bold tracking-tight text-tn-blue-deep sm:text-[32px]">Ticket {ticket.id}</h1>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.3fr]">
          <div className="space-y-4">
            <div className="rounded-[20px] border border-tn-border bg-white p-5 shadow-soft">
              <div className="flex items-center justify-between gap-3">
                <StatusBadge status={ticket.status} />
                <PriorityBadge priority={ticket.priority} />
              </div>
              <h3 className="mt-3 text-[16px] font-bold text-tn-ink">{ticket.subject}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-tn-muted">{ticket.description}</p>

              <div className="mt-4 space-y-2 border-t border-dashed border-tn-border pt-4 text-[12.5px]">
                <div className="flex justify-between gap-3">
                  <span className="text-tn-muted">Category</span>
                  <span className="font-semibold text-tn-ink">{ticket.category}</span>
                </div>
                {ticket.bookingId ? (
                  <div className="flex justify-between gap-3">
                    <span className="text-tn-muted">Booking ID</span>
                    <span className="font-mono font-semibold text-tn-ink">{ticket.bookingId}</span>
                  </div>
                ) : null}
                {ticket.vendorName ? (
                  <div className="flex justify-between gap-3">
                    <span className="text-tn-muted">Vendor</span>
                    <span className="font-semibold text-tn-ink">{ticket.vendorName}</span>
                  </div>
                ) : null}
                <div className="flex justify-between gap-3">
                  <span className="text-tn-muted">Assigned agent</span>
                  <span className="font-semibold text-tn-ink">{ticket.assignedAdmin || "Not yet assigned"}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-tn-muted">Raised on</span>
                  <span className="font-semibold text-tn-ink">{new Date(ticket.createdAt).toLocaleString("en-IN")}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-tn-muted">Last updated</span>
                  <span className="font-semibold text-tn-ink">{new Date(ticket.updatedAt).toLocaleString("en-IN")}</span>
                </div>
              </div>

              <StatusTimeline history={ticket.history} />
            </div>
          </div>

          <div className="h-[75vh] min-h-[400px] max-h-[560px] overflow-hidden rounded-[20px] border border-tn-border bg-tn-bg/40 shadow-soft">
            <div className="flex items-center gap-3 border-b border-tn-border bg-white px-4 py-3.5">
              <span className="h-2.5 w-2.5 rounded-full bg-tn-green shadow-[0_0_0_3px_rgba(30,158,90,0.2)]" />
              <div>
                <div className="text-[13.5px] font-bold text-tn-ink">TownNeed Support</div>
                <div className="text-[11.5px] text-tn-muted">We usually reply within a few hours</div>
              </div>
            </div>
            <div className="h-[calc(100%-64px)]">
              <TicketChat ticketId={ticket.id} token={guestToken} viewerRole="guest" ticketStatus={ticket.status} />
            </div>
          </div>
        </div>
      </main>
    </CustomerChrome>
  );
}

export default function TicketDetailPage() {
  return (
    <Suspense fallback={null}>
      <TicketDetailContent />
    </Suspense>
  );
}
