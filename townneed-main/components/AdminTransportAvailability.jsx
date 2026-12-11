"use client";

import { useEffect, useMemo, useState } from "react";
import { Building2, CheckCircle2, CircleSlash, MapPin, Search, Truck, Users } from "lucide-react";
import { AdminShell } from "./AdminShell";
import { apiJson } from "@/lib/api";

const base = "/api/v1/admin/transport";
const card = "rounded-2xl border border-tn-border bg-white p-4 shadow-sm";

export function AdminTransportAvailability() {
  const [rows, setRows] = useState([]);
  const [totals, setTotals] = useState({ cities: 0, enabled: 0, disabled: 0, activeVehicles: 0, activeDrivers: 0 });
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function refresh() {
    setLoading(true); setError("");
    try {
      const response = await apiJson(`${base}/city-availability`);
      setRows(response.data.rows || []); setTotals(response.data.totals || totals);
    } catch (failure) { setError(failure.message); }
    finally { setLoading(false); }
  }
  useEffect(() => { refresh(); }, []);

  async function toggle(row) {
    const enabled = !row.enabled;
    if (!enabled && !window.confirm(`Disable transport services in ${row.name}? Existing bookings will remain unaffected.`)) return;
    const previous = rows;
    setRows((current) => current.map((item) => item.key === row.key ? { ...item, enabled } : item));
    setMessage(""); setError("");
    try {
      await apiJson(`${base}/city-availability/${encodeURIComponent(row.key)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled }) });
      setMessage(`Transport ${enabled ? "enabled" : "disabled"} for ${row.name}.`);
      await refresh();
    } catch (failure) { setRows(previous); setError(failure.message); }
  }

  const visible = useMemo(() => rows.filter((row) => row.name.toLowerCase().includes(query.toLowerCase()) && (status === "all" || (status === "enabled" ? row.enabled : !row.enabled))), [rows, query, status]);
  const stats = [[Building2, "Total Cities", totals.cities, "text-blue-700 bg-blue-50"], [CheckCircle2, "Transport Enabled", totals.enabled, "text-emerald-700 bg-emerald-50"], [CircleSlash, "Transport Disabled", totals.disabled, "text-red-700 bg-red-50"], [Truck, "Active Vehicles", totals.activeVehicles, "text-blue-700 bg-blue-50"], [Users, "Active Drivers", totals.activeDrivers, "text-violet-700 bg-violet-50"]];

  return <AdminShell title="Transport – City Availability" active="/admin/transport/availability">
    <div className="grid gap-5 text-slate-900">
      <header><h1 className="text-2xl font-bold text-tn-blue-deep">Transport – City Availability</h1><p className="mt-1 text-sm text-tn-muted">Manage transport services city-wise. Show transport to customers only in enabled cities.</p></header>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{stats.map(([Icon, label, value, style]) => <div key={label} className={card + " flex items-center gap-3"}><span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${style}`}><Icon size={20} /></span><div><p className="text-xs text-tn-muted">{label}</p><p className="text-2xl font-bold text-tn-blue-deep">{value}</p></div></div>)}</div>
      <section className={card}>
        <div className="mb-4 flex flex-wrap gap-3"><label className="relative min-w-[240px] flex-1"><Search size={16} className="absolute left-3 top-3 text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search city..." className="w-full rounded-xl border border-tn-border py-2.5 pl-9 pr-3 text-sm" /></label><select value={status} onChange={(event) => setStatus(event.target.value)} className="rounded-xl border border-tn-border px-3 py-2.5 text-sm"><option value="all">All cities</option><option value="enabled">Enabled</option><option value="disabled">Disabled</option></select></div>
        {loading ? <p className="py-8 text-center text-sm text-tn-muted">Loading city availability...</p> : <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-tn-muted"><tr>{["#", "City", "Transport Status", "Vehicle Types", "Drivers", "Service Area", "Last Updated", "Action"].map((heading) => <th key={heading} className="px-3 py-3">{heading}</th>)}</tr></thead><tbody>{visible.map((row, index) => <tr key={row.key} className="border-t border-tn-border"><td className="px-3 py-3">{index + 1}</td><td className="px-3 py-3 font-semibold"><span className="mr-1 inline-flex text-violet-600"><MapPin size={15} /></span>{row.name}</td><td className="px-3 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${row.enabled ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{row.enabled ? "Enabled" : "Disabled"}</span></td><td className="px-3 py-3">{row.configuredVehicles || "—"}</td><td className="px-3 py-3">{row.availableDrivers}</td><td className="px-3 py-3">{row.serviceArea ? <span className="text-emerald-700">● Configured</span> : "—"}</td><td className="px-3 py-3 text-tn-muted">{row.lastUpdated ? new Date(row.lastUpdated).toLocaleString("en-IN") : "—"}</td><td className="px-3 py-3"><button type="button" role="switch" aria-checked={row.enabled} aria-label={`${row.enabled ? "Disable" : "Enable"} transport in ${row.name}`} onClick={() => toggle(row)} className={`relative h-7 w-12 rounded-full transition ${row.enabled ? "bg-tn-blue" : "bg-slate-300"}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${row.enabled ? "left-6" : "left-1"}`} /></button></td></tr>)}{!visible.length && <tr><td colSpan="8" className="px-3 py-8 text-center text-tn-muted">No cities found.</td></tr>}</tbody></table></div>}
        {message && <p role="status" className="mt-3 text-sm text-emerald-700">{message}</p>}{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      </section>
    </div>
  </AdminShell>;
}
