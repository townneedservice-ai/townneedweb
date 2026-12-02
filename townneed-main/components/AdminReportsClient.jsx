"use client";

import { useEffect, useMemo, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { apiJson } from "@/lib/api";

const RANGE_OPTIONS = [
  { key: "7", label: "Last 7 days" },
  { key: "30", label: "Last 30 days" },
  { key: "90", label: "Last 90 days" },
  { key: "all", label: "All time" },
];

const STATUS_META = {
  unassigned: { label: "Unassigned", bar: "bg-tn-faint", tone: "text-tn-muted" },
  assigned: { label: "Assigned", bar: "bg-tn-blue", tone: "text-tn-blue-deep" },
  in_progress: { label: "In Progress", bar: "bg-tn-amber", tone: "text-tn-amber" },
  completed: { label: "Completed", bar: "bg-tn-green", tone: "text-tn-green-deep" },
  canceled: { label: "Canceled", bar: "bg-red-500", tone: "text-red-700" },
};

function StatCard({ value, label, tone }) {
  return (
    <div className="min-w-[140px] flex-1 rounded-[14px] border border-tn-border bg-tn-surface px-4 py-3.5">
      <b className={`block font-mono text-[22px] ${tone || "text-tn-blue-deep"}`}>{value}</b>
      <span className="text-[12px] font-semibold text-tn-muted">{label}</span>
    </div>
  );
}

function BarRow({ label, count, total, barClassName }) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div className="flex items-center gap-3">
      <div className="w-[130px] shrink-0 truncate text-[12.5px] font-semibold text-tn-ink">{label}</div>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-tn-bg">
        <div className={`h-full rounded-full ${barClassName}`} style={{ width: `${Math.max(pct, count > 0 ? 3 : 0)}%` }} />
      </div>
      <div className="w-[56px] shrink-0 text-right font-mono text-[12.5px] text-tn-muted">{count}</div>
    </div>
  );
}

function DailyTrendChart({ dailyTrend }) {
  if (!dailyTrend || dailyTrend.length === 0) {
    return <p className="text-[13px] text-tn-muted">No bookings in this range.</p>;
  }

  const max = Math.max(...dailyTrend.map((day) => day.count), 1);

  return (
    <div className="flex h-[160px] items-end gap-[6px] overflow-x-auto pb-1">
      {dailyTrend.map((day) => {
        const heightPct = Math.max((day.count / max) * 100, day.count > 0 ? 6 : 0);
        return (
          <div key={day.date} className="flex h-full min-w-[28px] flex-1 flex-col items-center justify-end gap-1">
            <span className="text-[11px] font-semibold text-tn-ink">{day.count || ""}</span>
            <div className="w-full max-w-[26px] rounded-t-[4px] bg-tn-blue" style={{ height: `${heightPct}%` }} />
            <span className="whitespace-nowrap text-[10px] text-tn-faint">
              {new Date(day.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function AdminReportsClient() {
  const [range, setRange] = useState("30");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      try {
        const query = new URLSearchParams();
        if (range !== "all") {
          const from = new Date();
          from.setDate(from.getDate() - Number(range));
          query.set("from", from.toISOString().slice(0, 10));
        }

        const result = await apiJson(`/api/v1/admin/reports/bookings?${query.toString()}`);
        if (active) {
          setReport(result.data);
          setError("");
        }
      } catch (loadError) {
        if (active) setError(loadError?.message || "Unable to load report data.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [range]);

  const statusEntries = useMemo(() => {
    if (!report) return [];
    return Object.keys(STATUS_META).map((key) => ({
      key,
      ...STATUS_META[key],
      count: report.byStatus[key] || 0,
    }));
  }, [report]);

  return (
    <AdminShell title="Reports" active="/admin/reports">
      <div className="mb-5 flex flex-wrap gap-2">
        {RANGE_OPTIONS.map((option) => (
          <button
            key={option.key}
            type="button"
            onClick={() => setRange(option.key)}
            className={`rounded-full border px-3.5 py-2 text-[12.5px] font-bold uppercase tracking-wide transition-colors ${
              range === option.key ? "border-tn-blue bg-tn-blue text-white" : "border-tn-border bg-white text-tn-muted hover:border-tn-blue hover:text-tn-blue-deep"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {error ? <div className="mb-5 rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">{error}</div> : null}

      {loading ? (
        <div className="rounded-[14px] border border-tn-border bg-tn-surface px-4 py-8 text-center text-[13px] text-tn-muted">Loading report...</div>
      ) : !report ? null : (
        <>
          <div className="mb-6 flex flex-wrap gap-3">
            <StatCard value={report.totalBookings} label="Total bookings" />
            {statusEntries.map((entry) => (
              <StatCard key={entry.key} value={entry.count} label={entry.label} tone={entry.tone} />
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-[18px] border border-tn-border bg-tn-surface p-5">
              <h3 className="mb-4 text-[15px] font-bold text-tn-blue-deep">Bookings by status</h3>
              <div className="space-y-3">
                {statusEntries.map((entry) => (
                  <BarRow key={entry.key} label={entry.label} count={entry.count} total={report.totalBookings} barClassName={entry.bar} />
                ))}
              </div>
            </section>

            <section className="rounded-[18px] border border-tn-border bg-tn-surface p-5">
              <h3 className="mb-4 text-[15px] font-bold text-tn-blue-deep">Bookings by category</h3>
              {report.byCategory.length === 0 ? (
                <p className="text-[13px] text-tn-muted">No bookings in this range.</p>
              ) : (
                <div className="space-y-3">
                  {report.byCategory.map((entry) => (
                    <BarRow key={entry.category} label={entry.category} count={entry.count} total={report.totalBookings} barClassName="bg-tn-blue" />
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-[18px] border border-tn-border bg-tn-surface p-5 lg:col-span-2">
              <h3 className="mb-4 text-[15px] font-bold text-tn-blue-deep">Bookings per day</h3>
              <DailyTrendChart dailyTrend={report.dailyTrend} />
            </section>
          </div>
        </>
      )}
    </AdminShell>
  );
}
