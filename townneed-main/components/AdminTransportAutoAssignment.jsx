"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Save, Settings2 } from "lucide-react";
import { AdminShell } from "./AdminShell";
import { apiJson } from "@/lib/api";

const base = "/api/v1/admin/transport";
const card = "rounded-2xl border border-tn-border bg-white p-5 shadow-sm";
const input = "w-full rounded-xl border border-tn-border bg-white px-3 py-2.5 text-sm outline-none focus:border-tn-blue";
const defaults = { enabled: false, strategy: "nearest", primaryRadiusKm: 3, extendedRadiusKm: 5, maxAttempts: 5, reminderMinutes: 5, responseTimeoutMinutes: 10, maxBookingWaitMinutes: 30, expandRadius: true, walletValidation: true, telegramNotification: true, telegramAdminNotification: true, manualOverride: true, automaticReassignment: true, automaticCancellation: false };

export function AdminTransportAutoAssignment() {
  const [configuration, setConfiguration] = useState(null);
  const [cityKey, setCityKey] = useState("");
  const [vehicleTypeId, setVehicleTypeId] = useState("");
  const [settings, setSettings] = useState(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    apiJson(`${base}/configuration`).then((response) => {
      setConfiguration(response.data);
      const first = response.data?.cities?.[0];
      if (first) setCityKey(first.key);
    }).catch((failure) => setError(failure.message)).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!cityKey) return;
    setError("");
    apiJson(`${base}/auto-assignment/${encodeURIComponent(cityKey)}`).then((response) => {
      const rows = response.data?.settings || [];
      const row = rows.find((item) => String(item.vehicleTypeId ?? "") === String(vehicleTypeId));
      setSettings({ ...defaults, ...(row || {}) });
    }).catch((failure) => setError(failure.message));
  }, [cityKey, vehicleTypeId]);

  const vehicleTypes = useMemo(() => configuration?.vehicleTypes?.filter((item) => item.active) || [], [configuration]);
  const cityName = configuration?.cities?.find((item) => item.key === cityKey)?.name || cityKey;
  const update = (key, value) => setSettings((current) => ({ ...current, [key]: value }));

  async function save(event) {
    event.preventDefault(); setSaving(true); setMessage(""); setError("");
    try {
      await apiJson(`${base}/auto-assignment/${encodeURIComponent(cityKey)}`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...settings, vehicleTypeId: vehicleTypeId || null, updatedBy: "admin" }),
      });
      setMessage("Auto-assignment settings saved. Runtime assignment remains disabled until the complete driver response flow is enabled.");
    } catch (failure) { setError(failure.message); }
    finally { setSaving(false); }
  }

  if (loading) return <AdminShell title="Transport – Auto Assignment" active="/admin/transport/auto-assignment"><p role="status">Loading auto-assignment settings...</p></AdminShell>;

  return <AdminShell title="Transport – Auto Assignment" active="/admin/transport/auto-assignment">
    <div className="grid gap-5 text-slate-900">
      <header><h1 className="text-2xl font-bold text-tn-blue-deep">Automatic Driver Assignment</h1><p className="mt-1 max-w-3xl text-sm text-tn-muted">Configure city-wise and vehicle-wise assignment rules. Automatic dispatch is disabled by default and will not replace manual assignment.</p></header>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <form className={card + " grid gap-5"} onSubmit={save}>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-semibold">City<select className={input} value={cityKey} onChange={(event) => setCityKey(event.target.value)}>{(configuration?.cities || []).map((city) => <option key={city.key} value={city.key}>{city.name}</option>)}</select></label>
          <label className="grid gap-1.5 text-sm font-semibold">Vehicle type<select className={input} value={vehicleTypeId} onChange={(event) => setVehicleTypeId(event.target.value)}><option value="">All vehicle types</option>{vehicleTypes.map((type) => <option key={type.id} value={type.id}>{type.subcategory?.label || `Vehicle ${type.id}`}</option>)}</select></label>
        </div>
        <div className="flex items-center justify-between rounded-xl bg-slate-50 p-4"><div><p className="font-semibold">Enable automatic assignment</p><p className="text-xs text-tn-muted">Current scope: {cityName}{vehicleTypeId ? " · vehicle-specific" : " · city default"}</p></div><button type="button" role="switch" aria-checked={settings.enabled} onClick={() => update("enabled", !settings.enabled)} className={`relative h-7 w-12 rounded-full transition ${settings.enabled ? "bg-tn-blue" : "bg-slate-300"}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${settings.enabled ? "left-6" : "left-1"}`} /></button></div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="grid gap-1.5 text-sm font-semibold">Strategy<select className={input} value={settings.strategy} onChange={(event) => update("strategy", event.target.value)}><option value="nearest">Nearest driver</option><option value="round_robin">Round robin</option><option value="least_assigned">Least assigned rides</option><option value="first_available">First available</option><option value="manual">Manual assignment</option></select></label>
          {[["primaryRadiusKm", "Primary radius (km)"], ["extendedRadiusKm", "Extended radius (km)"], ["maxAttempts", "Maximum attempts"], ["reminderMinutes", "Reminder (minutes)"], ["responseTimeoutMinutes", "Response timeout (minutes)"], ["maxBookingWaitMinutes", "Maximum wait (minutes)"]].map(([key, label]) => <label key={key} className="grid gap-1.5 text-sm font-semibold">{label}<input className={input} type="number" min="1" step={key.includes("Radius") ? "0.1" : "1"} value={settings[key]} onChange={(event) => update(key, Number(event.target.value))} /></label>)}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[["expandRadius", "Automatically expand radius"], ["walletValidation", "Require wallet validation"], ["telegramNotification", "Notify driver on Telegram"], ["telegramAdminNotification", "Notify admin on Telegram"], ["manualOverride", "Allow manual override"], ["automaticReassignment", "Allow automatic reassignment"], ["automaticCancellation", "Allow automatic cancellation"]].map(([key, label]) => <label key={key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(settings[key])} onChange={(event) => update(key, event.target.checked)} />{label}</label>)}</div>
        <div className="flex flex-wrap items-center gap-3"><button type="submit" disabled={saving || !cityKey} className="tn-btn tn-btn-primary inline-flex items-center gap-2"><Save size={16} />{saving ? "Saving..." : "Save Settings"}</button>{message && <p role="status" className="flex items-center gap-1 text-sm text-emerald-700"><CheckCircle2 size={16} />{message}</p>}</div>
      </form>
      <section className={card + " flex gap-3 bg-blue-50 text-sm text-blue-900"}><Settings2 className="mt-0.5 shrink-0" size={20} /><p>Drivers without a confirmed base location remain available for manual assignment but are excluded from nearest-driver matching.</p></section>
    </div>
  </AdminShell>;
}
