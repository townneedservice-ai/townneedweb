"use client";

import { useEffect, useMemo, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { TicketChat } from "@/components/TicketChat";
import {
  connectSupportSocket,
  ensureAdminAuth,
  supportFetch,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
} from "@/lib/supportClient";

const QUICK_REPLIES = [
  "Thanks for reaching out, we're looking into this now.",
  "Your vendor has been reassigned, they'll reach out shortly.",
  "Could you share a photo of the issue?",
  "This has been resolved. Let us know if anything else comes up.",
];

function StatCard({ value, label, tone }) {
  return (
    <div className="min-w-[140px] flex-1 rounded-[14px] border border-tn-border bg-tn-surface px-4 py-3.5">
      <b className={`block font-mono text-[22px] ${tone === "warn" ? "text-tn-amber" : tone === "good" ? "text-tn-green-deep" : "text-tn-blue-deep"}`}>
        {value}
      </b>
      <span className="text-[12px] font-semibold text-tn-muted">{label}</span>
    </div>
  );
}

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
    priority === "Urgent" ? "bg-red-50 text-red-700 border-red-200" : priority === "High" ? "bg-tn-amber-tint text-tn-amber border-tn-amber-tint" : "bg-tn-bg text-tn-muted border-tn-border";

  return <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold ${tone}`}>{priority}</span>;
}

function TicketDetailPanel({ ticket, adminToken, adminName, onClose, onUpdated }) {
  const [status, setStatus] = useState(ticket.status);
  const [priority, setPriority] = useState(ticket.priority);
  const [saving, setSaving] = useState(false);
  const [attachments, setAttachments] = useState([]);

  useEffect(() => {
    setStatus(ticket.status);
    setPriority(ticket.priority);
  }, [ticket.id, ticket.status, ticket.priority]);

  useEffect(() => {
    let active = true;
    supportFetch(`/api/support/tickets/${encodeURIComponent(ticket.id)}/messages`, {}, adminToken)
      .then((result) => {
        if (!active) return;
        const files = (result.data || []).flatMap((message) => message.attachments || []);
        setAttachments(files);
      })
      .catch(() => {
        if (active) setAttachments([]);
      });
    return () => {
      active = false;
    };
  }, [ticket.id, adminToken]);

  const applyPatch = async (patch) => {
    setSaving(true);
    try {
      const result = await supportFetch(
        `/api/support/tickets/${encodeURIComponent(ticket.id)}`,
        { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) },
        adminToken
      );
      onUpdated(result.data);
    } catch (_error) {
      // Revert local control state on failure.
      setStatus(ticket.status);
      setPriority(ticket.priority);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid h-full grid-rows-[auto_1fr] overflow-hidden rounded-[20px] border border-tn-border bg-white shadow-deep lg:grid-cols-[1fr_1.2fr] lg:grid-rows-1">
      <div className="overflow-y-auto border-b border-tn-border p-5 lg:border-b-0 lg:border-r">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <div className="font-mono text-[12px] text-tn-faint">{ticket.id}</div>
            <h3 className="mt-1 text-[17px] font-bold text-tn-ink">{ticket.subject}</h3>
          </div>
          <button type="button" onClick={onClose} className="rounded-full border border-tn-border px-2.5 py-1 text-[15px] leading-none text-tn-muted hover:bg-tn-surface">
            x
          </button>
        </div>

        <p className="mb-4 text-[13.5px] leading-relaxed text-tn-muted">{ticket.description}</p>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-[11.5px] font-bold uppercase tracking-wide text-tn-faint">Status</label>
            <select
              value={status}
              disabled={saving}
              onChange={(event) => {
                setStatus(event.target.value);
                applyPatch({ status: event.target.value });
              }}
              className="w-full rounded-[10px] border border-tn-border bg-white px-3 py-2 text-[13px] text-tn-ink outline-none focus:border-tn-blue"
            >
              {TICKET_STATUSES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-[11.5px] font-bold uppercase tracking-wide text-tn-faint">Priority</label>
            <select
              value={priority}
              disabled={saving}
              onChange={(event) => {
                setPriority(event.target.value);
                applyPatch({ priority: event.target.value });
              }}
              className="w-full rounded-[10px] border border-tn-border bg-white px-3 py-2 text-[13px] text-tn-ink outline-none focus:border-tn-blue"
            >
              {TICKET_PRIORITIES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => applyPatch({ assignedAdmin: adminName })}
            disabled={saving || ticket.assignedAdmin === adminName}
            className="flex-1 rounded-[10px] border border-tn-border px-3 py-2 text-[12.5px] font-semibold text-tn-blue-deep transition-colors hover:border-tn-blue disabled:cursor-not-allowed disabled:opacity-60"
          >
            {ticket.assignedAdmin === adminName ? "Assigned to you" : "Assign to me"}
          </button>
        </div>

        <div className="mt-5 space-y-2 border-t border-dashed border-tn-border pt-4 text-[12.5px]">
          <div className="mb-2 text-[11.5px] font-bold uppercase tracking-wide text-tn-faint">Booking details</div>
          {ticket.bookingId ? (
            <div className="flex justify-between gap-3">
              <span className="text-tn-muted">Booking ID</span>
              <span className="font-mono font-semibold text-tn-ink">{ticket.bookingId}</span>
            </div>
          ) : null}
          {ticket.service ? (
            <div className="flex justify-between gap-3">
              <span className="text-tn-muted">Service</span>
              <span className="font-semibold text-tn-ink">{ticket.service}</span>
            </div>
          ) : null}
          {ticket.vendorName ? (
            <div className="flex justify-between gap-3">
              <span className="text-tn-muted">Vendor</span>
              <span className="font-semibold text-tn-ink">{ticket.vendorName}</span>
            </div>
          ) : null}
          <div className="mb-2 mt-3 text-[11.5px] font-bold uppercase tracking-wide text-tn-faint">Customer details</div>
          <div className="flex justify-between gap-3">
            <span className="text-tn-muted">Name</span>
            <span className="font-semibold text-tn-ink">{ticket.customerName || "-"}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-tn-muted">Phone</span>
            <span className="font-semibold text-tn-ink">{ticket.contactNumber || "-"}</span>
          </div>
        </div>

        {attachments.length > 0 ? (
          <div className="mt-5 border-t border-dashed border-tn-border pt-4">
            <div className="mb-2 text-[11.5px] font-bold uppercase tracking-wide text-tn-faint">Attachments</div>
            <div className="space-y-1.5">
              {attachments.map((attachment) => (
                <a
                  key={attachment.id}
                  href={attachment.filePath}
                  download
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 rounded-[8px] border border-tn-border px-3 py-2 text-[12px] font-semibold text-tn-blue-deep hover:border-tn-blue"
                >
                  <span className="truncate">📎 {attachment.fileName}</span>
                  <span className="text-tn-faint">Download</span>
                </a>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <div className="min-h-[420px]">
        <TicketChat ticketId={ticket.id} token={adminToken} viewerRole="admin" ticketStatus={status} quickReplies={QUICK_REPLIES} />
      </div>
    </div>
  );
}

export function AdminSupportClient() {
  const [adminAuth, setAdminAuth] = useState(null);
  const [authError, setAuthError] = useState("");
  const [stats, setStats] = useState({ total: 0, open: 0, inProgress: 0, waiting: 0, resolved: 0, today: 0 });
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [selectedTicketId, setSelectedTicketId] = useState(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    let active = true;

    ensureAdminAuth()
      .then((auth) => {
        if (!active) return;
        if (!auth) {
          setAuthError("Unable to connect the support module to your admin session. Try reloading this page.");
          return;
        }
        setAdminAuth(auth);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const refreshStats = async (token) => {
    try {
      const result = await supportFetch("/api/support/admin/stats", {}, token);
      setStats(result.data);
    } catch (_error) {
      // Keep previous stats on failure.
    }
  };

  const refreshTickets = async (token) => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    params.set("status", statusFilter);
    params.set("category", categoryFilter);
    params.set("priority", priorityFilter);

    const result = await supportFetch(`/api/support/tickets?${params.toString()}`, {}, token);
    setTickets(result.data || []);
  };

  useEffect(() => {
    if (!adminAuth?.token) return;
    refreshStats(adminAuth.token);
    refreshTickets(adminAuth.token);
  }, [adminAuth?.token, search, statusFilter, categoryFilter, priorityFilter]);

  useEffect(() => {
    if (!adminAuth?.token) return undefined;

    const socket = connectSupportSocket(adminAuth.token);

    socket.on("ticket:new", (ticket) => {
      setTickets((current) => [ticket, ...current]);
      refreshStats(adminAuth.token);
      setToast(`New ticket ${ticket.id}: ${ticket.subject}`);
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        new Notification("New support ticket", { body: ticket.subject });
      }
    });

    socket.on("ticket:activity", ({ ticketId, message }) => {
      setTickets((current) => current.map((ticket) => (ticket.id === ticketId ? { ...ticket, updatedAt: message.createdAt } : ticket)));
      if (message.senderType === "customer" && ticketId !== selectedTicketId) {
        setToast(`New message on ${ticketId}`);
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification("New support message", { body: message.body || "New attachment received" });
        }
      }
    });

    socket.on("ticket:updated", (ticket) => {
      setTickets((current) => current.map((item) => (item.id === ticket.id ? ticket : item)));
    });

    return () => socket.disconnect();
  }, [adminAuth?.token, selectedTicketId]);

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

  const selectedTicket = useMemo(() => tickets.find((ticket) => ticket.id === selectedTicketId) || null, [tickets, selectedTicketId]);

  return (
    <AdminShell title="Support" active="/admin/support">
      {toast ? (
        <div className="fixed right-5 top-20 z-50 rounded-[14px] border border-tn-blue-tint-2 bg-tn-blue-tint px-4 py-3 text-[13px] font-semibold text-tn-blue-deep shadow-deep">
          {toast}
        </div>
      ) : null}

      {authError ? (
        <div className="rounded-[14px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">{authError}</div>
      ) : loading ? (
        <div className="rounded-[14px] border border-tn-border bg-white p-8 text-center text-[13.5px] text-tn-muted">Loading support module...</div>
      ) : selectedTicket ? (
        <div className="h-[calc(100vh-160px)]">
          <TicketDetailPanel
            ticket={selectedTicket}
            adminToken={adminAuth.token}
            adminName={adminAuth.name}
            onClose={() => setSelectedTicketId(null)}
            onUpdated={(updated) => setTickets((current) => current.map((item) => (item.id === updated.id ? updated : item)))}
          />
        </div>
      ) : (
        <>
          <div className="mb-6 flex flex-wrap gap-3">
            <StatCard value={stats.total} label="Total tickets" />
            <StatCard value={stats.open} label="Open tickets" />
            <StatCard value={stats.inProgress} label="In progress" tone="warn" />
            <StatCard value={stats.waiting} label="Waiting on customer" />
            <StatCard value={stats.resolved} label="Resolved / Closed" tone="good" />
            <StatCard value={stats.today} label="Today's tickets" />
          </div>

          <div className="mb-4 flex flex-wrap gap-2">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search ticket ID, subject, customer, booking..."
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
            <select value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)} className="rounded-[10px] border border-tn-border bg-white px-3 py-2.5 text-[13px]">
              <option value="all">All priority</option>
              {TICKET_PRIORITIES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-hidden rounded-[14px] border border-tn-border bg-tn-surface">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="bg-[#F8F9F6] text-left text-[11px] font-bold uppercase tracking-[0.04em] text-tn-faint">
                  <th className="px-4 py-3">Ticket</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Updated</th>
                </tr>
              </thead>
              <tbody>
                {tickets.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-tn-muted">
                      No tickets match your filters.
                    </td>
                  </tr>
                ) : (
                  tickets.map((ticket) => (
                    <tr
                      key={ticket.id}
                      onClick={() => setSelectedTicketId(ticket.id)}
                      className="cursor-pointer border-b border-tn-border transition-colors last:border-b-0 hover:bg-tn-blue-tint/15"
                    >
                      <td className="px-4 py-3.5">
                        <div className="font-mono text-[12px] text-tn-faint">{ticket.id}</div>
                        <div className="font-semibold text-tn-ink">{ticket.subject}</div>
                      </td>
                      <td className="px-4 py-3.5 text-tn-ink">{ticket.customerName || "-"}</td>
                      <td className="px-4 py-3.5 text-tn-muted">{ticket.category}</td>
                      <td className="px-4 py-3.5">
                        <PriorityBadge priority={ticket.priority} />
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={ticket.status} />
                      </td>
                      <td className="px-4 py-3.5 text-tn-muted">{new Date(ticket.updatedAt).toLocaleString("en-IN")}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </AdminShell>
  );
}
