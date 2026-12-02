"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CustomerChrome } from "@/components/CustomerChrome";
import { connectSupportSocket, ensureGuestAuth, supportFetch, TICKET_CATEGORIES, TICKET_STATUSES } from "@/lib/supportClient";

const PAGE_SIZE = 6;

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

function SkeletonCard() {
  return (
    <div className="animate-pulse rounded-[18px] border border-tn-border bg-white p-5">
      <div className="h-3 w-24 rounded bg-tn-bg" />
      <div className="mt-3 h-4 w-3/5 rounded bg-tn-bg" />
      <div className="mt-2 h-3 w-2/5 rounded bg-tn-bg" />
      <div className="mt-4 h-3 w-full rounded bg-tn-bg" />
      <div className="mt-4 flex gap-2">
        <div className="h-6 w-16 rounded-full bg-tn-bg" />
        <div className="h-6 w-20 rounded-full bg-tn-bg" />
      </div>
    </div>
  );
}

function TicketCard({ ticket, onOpen }) {
  const lastMessage = ticket.lastMessage;

  return (
    <button
      type="button"
      onClick={() => onOpen(ticket.id)}
      className="flex w-full flex-col gap-3 rounded-[18px] border border-tn-border bg-white p-5 text-left shadow-[0_1px_2px_rgba(16,19,26,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:border-tn-blue/40 hover:shadow-card"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 font-mono text-[11.5px] text-tn-faint">
            <span>{ticket.id}</span>
            <span>&middot;</span>
            <span>{ticket.category}</span>
          </div>
          <h4 className="mt-1 truncate text-[15.5px] font-bold text-tn-ink">{ticket.subject}</h4>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <StatusBadge status={ticket.status} />
          <PriorityBadge priority={ticket.priority} />
        </div>
      </div>

      {ticket.bookingId ? (
        <div className="text-[12px] text-tn-muted">
          Booking <span className="font-mono font-semibold text-tn-ink">{ticket.bookingId}</span>
        </div>
      ) : null}

      {lastMessage ? (
        <div className="rounded-[12px] bg-tn-bg/60 px-3 py-2 text-[12.5px] text-tn-muted">
          <span className="font-semibold text-tn-ink">{lastMessage.senderType === "admin" ? "Support: " : "You: "}</span>
          <span className="line-clamp-1">{lastMessage.body || "Sent an attachment"}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap justify-between gap-2 border-t border-dashed border-tn-border pt-3 text-[11.5px] text-tn-faint">
        <span>Created {new Date(ticket.createdAt).toLocaleString("en-IN")}</span>
        <span>Updated {new Date(ticket.updatedAt).toLocaleString("en-IN")}</span>
      </div>
    </button>
  );
}

function SupportContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [guestToken, setGuestToken] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState("latest");
  const [currentPage, setCurrentPage] = useState(1);
  const [toast, setToast] = useState("");

  const redirectingToNew = Boolean(searchParams.get("bookingId"));

  useEffect(() => {
    if (redirectingToNew) {
      router.replace(`/support/new?${searchParams.toString()}`);
    }
  }, [redirectingToNew]);

  const refreshTickets = async (token) => {
    const result = await supportFetch("/api/support/tickets", {}, token);
    setTickets(result.data || []);
  };

  useEffect(() => {
    if (redirectingToNew) return undefined;
    let active = true;

    ensureGuestAuth()
      .then(async (auth) => {
        if (!active || !auth) return;
        setGuestToken(auth.token);
        await refreshTickets(auth.token);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [redirectingToNew]);

  useEffect(() => {
    if (!guestToken) return undefined;

    const socket = connectSupportSocket(guestToken);

    socket.on("message:new", (message) => {
      setTickets((current) =>
        current.map((ticket) =>
          ticket.id === message.ticketId
            ? { ...ticket, updatedAt: message.createdAt, lastMessage: { body: message.body, senderType: message.senderType, createdAt: message.createdAt } }
            : ticket
        )
      );
      if (message.senderType === "admin") {
        setToast("TownNeed Support replied to one of your tickets.");
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification("TownNeed Support", { body: message.body || "New reply on your ticket" });
        }
      }
    });

    socket.on("ticket:updated", (ticket) => {
      setTickets((current) => current.map((item) => (item.id === ticket.id ? { ...item, ...ticket } : item)));
    });

    return () => socket.disconnect();
  }, [guestToken]);

  useEffect(() => {
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      Notification.requestPermission();
    }
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, categoryFilter, sortOrder]);

  const filteredTickets = useMemo(() => {
    const normalizedQuery = search.trim().toLowerCase();

    const filtered = tickets.filter((ticket) => {
      const matchesQuery =
        !normalizedQuery ||
        [ticket.id, ticket.subject, ticket.bookingId].filter(Boolean).some((value) => String(value).toLowerCase().includes(normalizedQuery));
      const matchesStatus = statusFilter === "all" || ticket.status === statusFilter;
      const matchesCategory = categoryFilter === "all" || ticket.category === categoryFilter;
      return matchesQuery && matchesStatus && matchesCategory;
    });

    const sorted = [...filtered].sort((a, b) => {
      const diff = new Date(b.updatedAt) - new Date(a.updatedAt);
      return sortOrder === "latest" ? diff : -diff;
    });

    return sorted;
  }, [tickets, search, statusFilter, categoryFilter, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredTickets.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedTickets = filteredTickets.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  if (redirectingToNew) {
    return null;
  }

  return (
    <CustomerChrome active="support">
      <main className="tn-container py-10 pb-24">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-tn-blue-tint-2 bg-white px-4 py-1.5 font-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-tn-blue-deep shadow-sm">
              Support
            </span>
            <h1 className="mt-4 font-display text-[32px] font-bold tracking-tight text-tn-blue-deep sm:text-[38px]">My Support Tickets</h1>
            <p className="mt-2 max-w-[56ch] text-[15px] text-tn-muted">Track every ticket you've raised and chat directly with TownNeed Support.</p>
          </div>
          <Link href="/support/new" className="tn-btn tn-btn-primary">
            + Raise a new ticket
          </Link>
        </div>

        {toast ? (
          <div className="fixed right-5 top-20 z-50 rounded-[14px] border border-tn-green-tint-2 bg-tn-green-tint px-4 py-3 text-[13px] font-semibold text-tn-green-deep shadow-deep">
            {toast}
          </div>
        ) : null}

        <div className="mb-5 flex flex-wrap gap-2">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search ticket ID, subject, booking..."
            className="min-w-[240px] flex-1 rounded-[10px] border border-tn-border bg-white px-3.5 py-2.5 text-[13px] text-tn-ink outline-none focus:border-tn-blue"
          />
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded-[10px] border border-tn-border bg-white px-3 py-2.5 text-[13px]">
            <option value="all">All statuses</option>
            {TICKET_STATUSES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="rounded-[10px] border border-tn-border bg-white px-3 py-2.5 text-[13px]">
            <option value="all">All categories</option>
            {TICKET_CATEGORIES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} className="rounded-[10px] border border-tn-border bg-white px-3 py-2.5 text-[13px]">
            <option value="latest">Sort: Latest first</option>
            <option value="oldest">Sort: Oldest first</option>
          </select>
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <SkeletonCard key={index} />
            ))}
          </div>
        ) : filteredTickets.length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-tn-border bg-white p-12 text-center shadow-soft">
            <p className="text-[14.5px] font-semibold text-tn-muted">No support tickets found.</p>
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {paginatedTickets.map((ticket) => (
                <TicketCard key={ticket.id} ticket={ticket} onOpen={(id) => router.push(`/support/${id}`)} />
              ))}
            </div>

            {totalPages > 1 ? (
              <div className="mt-6 flex items-center justify-center gap-3 text-[13px] text-tn-muted">
                <button
                  type="button"
                  onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                  disabled={safePage <= 1}
                  className="inline-flex min-h-[44px] items-center rounded-[8px] border border-tn-border px-4 py-1.5 font-semibold hover:border-tn-blue hover:text-tn-blue-deep disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Prev
                </button>
                <span className="font-mono">
                  Page {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                  disabled={safePage >= totalPages}
                  className="inline-flex min-h-[44px] items-center rounded-[8px] border border-tn-border px-4 py-1.5 font-semibold hover:border-tn-blue hover:text-tn-blue-deep disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            ) : null}
          </>
        )}
      </main>
    </CustomerChrome>
  );
}

export default function SupportPage() {
  return (
    <Suspense fallback={null}>
      <SupportContent />
    </Suspense>
  );
}
