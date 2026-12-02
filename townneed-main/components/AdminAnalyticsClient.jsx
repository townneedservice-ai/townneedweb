"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  ArrowRight,
  BarChart3,
  CalendarCheck,
  CheckCircle2,
  Clock,
  ClipboardList,
  FolderPlus,
  Headset,
  IndianRupee,
  UserPlus,
  Users,
} from "lucide-react";
import { apiJson } from "@/lib/api";
import { ensureAdminAuth, supportFetch } from "@/lib/supportClient";

const SERVICE_PALETTE = ["#0554FB", "#EA580C", "#1E9E5A", "#7C3AED", "#0891B2", "#DB2777"];

const STATUS_META = {
  unassigned: { label: "Unassigned", color: "#93989F" },
  assigned: { label: "Assigned", color: "#0554FB" },
  in_progress: { label: "In Progress", color: "#B4761F" },
  completed: { label: "Completed", color: "#157C46" },
  canceled: { label: "Cancelled", color: "#C0392B" },
};

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const CHART_TOOLTIP_STYLE = { borderRadius: 10, border: "1px solid #E4E6E1", fontSize: 12.5 };
const CHART_AXIS_TICK = { fontSize: 12, fill: "#898781" };

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function monthLabel(dateStr) {
  if (!dateStr) return null;
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
}

function weekdayIndex(dateStr) {
  if (!dateStr) return null;
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  const jsDay = parsed.getDay();
  return jsDay === 0 ? 6 : jsDay - 1;
}

function formatRelativeTime(iso) {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const diffMin = Math.round((Date.now() - then) / 60000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.round(diffHr / 24)}d ago`;
}

function SummaryCard({ icon: Icon, value, label, sublabel, tone = "blue" }) {
  const toneClasses = {
    blue: "bg-tn-blue-tint text-tn-blue-deep",
    green: "bg-tn-green-tint text-tn-green-deep",
    amber: "bg-tn-amber-tint text-tn-amber",
    gray: "bg-tn-bg text-tn-muted",
  }[tone];

  return (
    <div className="group min-w-0 rounded-[16px] border border-tn-border bg-white p-5 shadow-[0_1px_2px_rgba(16,19,26,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card">
      <div className={`grid h-10 w-10 place-items-center rounded-[12px] ${toneClasses} transition-transform duration-200 group-hover:scale-110`}>
        <Icon className="h-5 w-5" />
      </div>
      <div className="mt-3 font-mono text-[24px] font-bold text-tn-ink">{value}</div>
      <div className="mt-0.5 text-[12.5px] font-semibold text-tn-muted">{label}</div>
      {sublabel ? <div className="mt-1 text-[11.5px] text-tn-faint">{sublabel}</div> : null}
    </div>
  );
}

function ChartCard({ title, subtitle, children, height = 260 }) {
  return (
    <div className="min-w-0 rounded-[16px] border border-tn-border bg-white p-5 shadow-[0_1px_2px_rgba(16,19,26,0.05)]">
      <h3 className="text-[14.5px] font-bold text-tn-ink">{title}</h3>
      {subtitle ? <p className="mt-0.5 text-[12px] text-tn-muted">{subtitle}</p> : null}
      <div style={{ height }} className="mt-3">
        {children}
      </div>
    </div>
  );
}

function QuickAction({ href, icon: Icon, label }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-[12px] border border-tn-border px-4 py-3 text-[13.5px] font-semibold text-tn-ink transition-colors hover:border-tn-blue hover:bg-tn-blue-tint/20 hover:text-tn-blue-deep"
    >
      <Icon className="h-[18px] w-[18px] text-tn-blue-deep" />
      {label}
    </Link>
  );
}

function MiniStat({ label, value }) {
  return (
    <div className="rounded-[12px] bg-tn-bg/60 p-3.5">
      <div className="font-mono text-[19px] font-bold text-tn-ink">{value}</div>
      <div className="mt-0.5 text-[11.5px] font-semibold text-tn-muted">{label}</div>
    </div>
  );
}

function LiveStatusRow({ label, value, tone }) {
  const dot = { green: "bg-tn-green", amber: "bg-tn-amber", gray: "bg-tn-faint" }[tone];
  return (
    <div className="flex items-center justify-between rounded-[10px] border border-tn-border px-4 py-3">
      <div className="flex items-center gap-2.5">
        <span className={`h-2.5 w-2.5 rounded-full ${dot}`} />
        <span className="text-[13px] font-semibold text-tn-ink">{label}</span>
      </div>
      <span className="font-mono text-[15px] font-bold text-tn-ink">{value}</span>
    </div>
  );
}

export function AdminAnalyticsClient({
  counts,
  unassigned = [],
  assigned = [],
  progress = [],
  completed = [],
  canceled = [],
  vendors: initialVendors = [],
  vendorsSummary: initialVendorsSummary = { online: 0, busy: 0, total: 0 },
}) {
  const [bookings, setBookings] = useState({ unassigned, assigned, in_progress: progress, completed, canceled });
  const [vendors, setVendors] = useState(initialVendors);
  const [vendorsSummary, setVendorsSummary] = useState(initialVendorsSummary);
  const [tickets, setTickets] = useState([]);

  useEffect(() => {
    let active = true;

    async function loadLiveData() {
      try {
        const dashResult = await apiJson("/api/v1/admin/dashboard");
        if (active && dashResult.data) {
          setBookings({
            unassigned: dashResult.data.unassigned || [],
            assigned: dashResult.data.assigned || [],
            in_progress: dashResult.data.inProgress || dashResult.data.in_progress || [],
            completed: dashResult.data.completed || [],
            canceled: dashResult.data.canceled || [],
          });
        }
      } catch (_error) {
        // Keep server-rendered fallback data.
      }

      try {
        const vendorResult = await apiJson("/api/v1/admin/vendors");
        if (active) {
          setVendors(vendorResult.data || []);
          if (vendorResult.summary) setVendorsSummary(vendorResult.summary);
        }
      } catch (_error) {
        // Keep server-rendered fallback data.
      }

      try {
        const auth = await ensureAdminAuth();
        if (auth && active) {
          const ticketResult = await supportFetch("/api/support/tickets", {}, auth.token);
          if (active) setTickets(ticketResult.data || []);
        }
      } catch (_error) {
        // Support ticket context is optional; ignore failures.
      }
    }

    loadLiveData();
    return () => {
      active = false;
    };
  }, []);

  const today = todayIso();

  const allBookings = useMemo(
    () => [...bookings.unassigned, ...bookings.assigned, ...bookings.in_progress, ...bookings.completed, ...bookings.canceled],
    [bookings]
  );

  const totals = useMemo(
    () => ({
      unassigned: bookings.unassigned.length || counts?.unassigned || 0,
      assigned: bookings.assigned.length || counts?.assigned || 0,
      in_progress: bookings.in_progress.length || counts?.in_progress || 0,
      completed: bookings.completed.length || counts?.completed || 0,
      canceled: bookings.canceled.length || counts?.canceled || 0,
    }),
    [bookings, counts]
  );

  const totalBookings = allBookings.length;
  const todaysBookings = useMemo(() => allBookings.filter((b) => b.date === today).length, [allBookings, today]);
  const completedToday = useMemo(() => bookings.completed.filter((b) => b.date === today).length, [bookings.completed, today]);
  const pendingToday = useMemo(() => bookings.unassigned.filter((b) => b.date === today).length, [bookings.unassigned, today]);

  const activeVendorsCount = vendors.length
    ? vendors.filter((v) => v.status === "online" || v.status === "busy").length
    : (vendorsSummary.online || 0) + (vendorsSummary.busy || 0);

  const liveStatus = useMemo(() => {
    if (!vendors.length) {
      return {
        online: vendorsSummary.online || 0,
        busy: vendorsSummary.busy || 0,
        offline: Math.max(0, (vendorsSummary.total || 0) - (vendorsSummary.online || 0) - (vendorsSummary.busy || 0)),
      };
    }
    return {
      online: vendors.filter((v) => v.status === "online").length,
      busy: vendors.filter((v) => v.status === "busy").length,
      offline: vendors.filter((v) => v.status === "offline").length,
    };
  }, [vendors, vendorsSummary]);

  const serviceBreakdown = useMemo(() => {
    const map = new Map();
    allBookings.forEach((b) => {
      const key = b.service || "Other";
      map.set(key, (map.get(key) || 0) + 1);
    });
    const sorted = Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, 6).map(([service, count]) => ({ service, count }));
    const restCount = sorted.slice(6).reduce((sum, [, count]) => sum + count, 0);
    if (restCount > 0) top.push({ service: "Other", count: restCount });
    return top;
  }, [allBookings]);

  const statusBreakdown = useMemo(
    () => Object.entries(STATUS_META).map(([key, meta]) => ({ key, name: meta.label, value: totals[key] || 0, color: meta.color })),
    [totals]
  );

  const weeklyActivity = useMemo(() => {
    const buckets = WEEKDAY_LABELS.map((day) => ({ day, count: 0 }));
    allBookings.forEach((b) => {
      const index = weekdayIndex(b.date);
      if (index !== null) buckets[index].count += 1;
    });
    return buckets;
  }, [allBookings]);

  const monthlyTrend = useMemo(() => {
    const buckets = new Map();
    allBookings.forEach((b) => {
      const label = monthLabel(b.date);
      if (!label) return;
      buckets.set(label, (buckets.get(label) || 0) + 1);
    });
    return Array.from(buckets.entries()).map(([month, count]) => ({ month, count }));
  }, [allBookings]);

  const recentBookings = useMemo(() => allBookings.slice(0, 5), [allBookings]);

  const recentActivity = useMemo(() => {
    const bookingEvents = [
      ...bookings.unassigned.slice(0, 3).map((b) => ({
        icon: ClipboardList,
        text: `New booking created - ${b.service || "Service"} for ${b.customerName || "a customer"}`,
        sortKey: new Date(`${b.date || today}T00:00:00`).getTime(),
        meta: b.date ? `Scheduled ${b.date}${b.slot ? `, ${b.slot}` : ""}` : "",
      })),
      ...[...bookings.assigned, ...bookings.in_progress].slice(0, 3).map((b) => ({
        icon: Users,
        text: `Vendor assigned - ${b.vendorName || "Vendor"} for ${b.service || "service"}`,
        sortKey: new Date(`${b.date || today}T00:00:00`).getTime(),
        meta: b.date ? `Scheduled ${b.date}${b.slot ? `, ${b.slot}` : ""}` : "",
      })),
      ...bookings.completed.slice(0, 3).map((b) => ({
        icon: CheckCircle2,
        text: `Booking completed - ${b.service || "Service"} for ${b.customerName || "a customer"}`,
        sortKey: new Date(`${b.date || today}T00:00:00`).getTime(),
        meta: b.date ? `Scheduled ${b.date}` : "",
      })),
    ];

    const ticketEvents = tickets.slice(0, 4).map((ticket) => ({
      icon: Headset,
      text: `Support ticket raised - ${ticket.subject}`,
      sortKey: new Date(ticket.createdAt).getTime(),
      meta: formatRelativeTime(ticket.createdAt),
    }));

    const vendorEvents = vendors
      .filter((v) => v.createdAt)
      .slice()
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 3)
      .map((vendor) => ({
        icon: UserPlus,
        text: `Vendor registered - ${vendor.name}`,
        sortKey: new Date(vendor.createdAt).getTime(),
        meta: formatRelativeTime(vendor.createdAt),
      }));

    return [...bookingEvents, ...ticketEvents, ...vendorEvents]
      .filter((event) => Number.isFinite(event.sortKey))
      .sort((a, b) => b.sortKey - a.sortKey)
      .slice(0, 8);
  }, [bookings, tickets, vendors, today]);

  return (
    <div className="space-y-6 pb-10">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <SummaryCard icon={ClipboardList} value={totalBookings} label="Total Bookings" sublabel="Across all statuses" tone="blue" />
        <SummaryCard icon={Users} value={activeVendorsCount} label="Active Vendors" sublabel="Online or busy right now" tone="green" />
        <SummaryCard icon={CalendarCheck} value={todaysBookings} label="Today's Bookings" sublabel="Scheduled for today" tone="blue" />
        <SummaryCard icon={CheckCircle2} value={totals.completed} label="Completed Services" sublabel="All-time completed" tone="green" />
        <SummaryCard icon={Clock} value={totals.unassigned} label="Pending Services" sublabel="Awaiting vendor assignment" tone="amber" />
        <SummaryCard icon={IndianRupee} value="Coming soon" label="Revenue" sublabel="Future ready - not tracked yet" tone="gray" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title="Monthly Bookings Trend" subtitle="All bookings by scheduled month">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={monthlyTrend}>
              <CartesianGrid stroke="#e1e0d9" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="month" tick={CHART_AXIS_TICK} axisLine={{ stroke: "#c3c2b7" }} tickLine={false} />
              <YAxis allowDecimals={false} tick={CHART_AXIS_TICK} axisLine={false} tickLine={false} width={28} />
              <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
              <Line type="monotone" dataKey="count" name="Bookings" stroke="#0554FB" strokeWidth={2.5} dot={{ r: 4, fill: "#0554FB" }} activeDot={{ r: 6 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Service-wise Bookings" subtitle="Share of bookings by category">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={serviceBreakdown} dataKey="count" nameKey="service" innerRadius={55} outerRadius={85} paddingAngle={2}>
                {serviceBreakdown.map((entry, index) => (
                  <Cell key={entry.service} fill={SERVICE_PALETTE[index % SERVICE_PALETTE.length]} stroke="#fff" strokeWidth={2} />
                ))}
              </Pie>
              <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Booking Status" subtitle="Current distribution across the pipeline">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={statusBreakdown} dataKey="value" nameKey="name" outerRadius={85} paddingAngle={2}>
                {statusBreakdown.map((entry) => (
                  <Cell key={entry.key} fill={entry.color} stroke="#fff" strokeWidth={2} />
                ))}
              </Pie>
              <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Weekly Booking Activity" subtitle="Bookings by day of week">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyActivity}>
              <CartesianGrid stroke="#e1e0d9" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="day" tick={CHART_AXIS_TICK} axisLine={{ stroke: "#c3c2b7" }} tickLine={false} />
              <YAxis allowDecimals={false} tick={CHART_AXIS_TICK} axisLine={false} tickLine={false} width={28} />
              <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
              <Bar dataKey="count" name="Bookings" fill="#0554FB" radius={[6, 6, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="min-w-0 rounded-[16px] border border-tn-border bg-white p-5 shadow-[0_1px_2px_rgba(16,19,26,0.05)]">
          <h3 className="text-[14.5px] font-bold text-tn-ink">Recent Activity</h3>
          {recentActivity.length === 0 ? (
            <p className="mt-4 text-[13px] text-tn-muted">No recent activity yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {recentActivity.map((event, index) => {
                const Icon = event.icon;
                return (
                  <div key={index} className="flex items-start gap-3 border-b border-dashed border-tn-border/70 pb-3 last:border-b-0 last:pb-0">
                    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-tn-blue-tint text-tn-blue-deep">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-semibold text-tn-ink">{event.text}</div>
                      {event.meta ? <div className="text-[11.5px] text-tn-faint">{event.meta}</div> : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="min-w-0 rounded-[16px] border border-tn-border bg-white p-5 shadow-[0_1px_2px_rgba(16,19,26,0.05)]">
          <h3 className="text-[14.5px] font-bold text-tn-ink">Quick Actions</h3>
          <div className="mt-4 grid gap-2.5">
            <QuickAction href="/admin/vendors" icon={UserPlus} label="Add Vendor" />
            <QuickAction href="/admin/categories" icon={FolderPlus} label="Create Category" />
            <QuickAction href="/admin/bookings" icon={ClipboardList} label="View Bookings" />
            <QuickAction href="/admin/support" icon={Headset} label="Support Tickets" />
            <QuickAction href="#" icon={BarChart3} label="Reports" />
          </div>
        </div>
      </div>

      <div className="rounded-[16px] border border-tn-border bg-white p-5 shadow-[0_1px_2px_rgba(16,19,26,0.05)]">
        <h3 className="text-[14.5px] font-bold text-tn-ink">Today's Performance</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <MiniStat label="Today's Bookings" value={todaysBookings} />
          <MiniStat label="Completed Today" value={completedToday} />
          <MiniStat label="Pending Today" value={pendingToday} />
          <MiniStat label="Avg. Response Time" value="Coming soon" />
          <MiniStat label="Avg. Service Time" value="Coming soon" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="min-w-0 rounded-[16px] border border-tn-border bg-white p-5 shadow-[0_1px_2px_rgba(16,19,26,0.05)]">
          <h3 className="text-[14.5px] font-bold text-tn-ink">Live Status</h3>
          <div className="mt-4 space-y-3">
            <LiveStatusRow label="Available Vendors" value={liveStatus.online} tone="green" />
            <LiveStatusRow label="Busy Vendors" value={liveStatus.busy} tone="amber" />
            <LiveStatusRow label="Offline Vendors" value={liveStatus.offline} tone="gray" />
          </div>
        </div>

        <div className="min-w-0 rounded-[16px] border border-tn-border bg-white p-5 shadow-[0_1px_2px_rgba(16,19,26,0.05)]">
          <h3 className="text-[14.5px] font-bold text-tn-ink">Top Booked Services</h3>
          <div className="mt-4 space-y-3">
            {serviceBreakdown.length === 0 ? (
              <p className="text-[13px] text-tn-muted">No bookings yet.</p>
            ) : (
              serviceBreakdown.map((item, index) => {
                const max = serviceBreakdown[0].count || 1;
                return (
                  <div key={item.service}>
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="font-semibold text-tn-ink">{item.service}</span>
                      <span className="font-mono text-tn-muted">{item.count}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-tn-bg">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${(item.count / max) * 100}%`, backgroundColor: SERVICE_PALETTE[index % SERVICE_PALETTE.length] }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <div className="rounded-[16px] border border-tn-border bg-white p-5 shadow-[0_1px_2px_rgba(16,19,26,0.05)]">
        <div className="flex items-center justify-between">
          <h3 className="text-[14.5px] font-bold text-tn-ink">Recent Bookings</h3>
          <Link href="/admin/bookings" className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-tn-blue-deep hover:underline">
            View All Bookings <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {recentBookings.length === 0 ? (
          <p className="mt-4 text-[13px] text-tn-muted">No bookings yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-[13px]">
              <thead>
                <tr className="text-left text-[11px] font-bold uppercase tracking-[0.04em] text-tn-faint">
                  <th className="border-b border-tn-border px-3 py-2.5">Booking ID</th>
                  <th className="border-b border-tn-border px-3 py-2.5">Service</th>
                  <th className="border-b border-tn-border px-3 py-2.5">Customer</th>
                  <th className="border-b border-tn-border px-3 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody>
                {recentBookings.map((booking) => {
                  const meta = STATUS_META[booking.status] || STATUS_META.unassigned;
                  const id = booking.reference || booking.bookingId || String(booking.id);
                  return (
                    <tr key={id} className="border-b border-tn-border last:border-b-0">
                      <td className="px-3 py-2.5 font-mono text-[12px] text-tn-faint">{id}</td>
                      <td className="px-3 py-2.5 font-semibold text-tn-ink">{booking.service}</td>
                      <td className="px-3 py-2.5 text-tn-muted">{booking.customerName}</td>
                      <td className="px-3 py-2.5">
                        <span
                          className="inline-flex rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold"
                          style={{ backgroundColor: `${meta.color}1A`, color: meta.color }}
                        >
                          {meta.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
