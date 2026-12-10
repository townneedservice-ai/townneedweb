"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { apiJson } from "@/lib/api";
import { transportVehicleLabel } from "@/lib/transport";

const base = "/api/v1/admin/transport";
const control = "w-full rounded-xl border border-tn-border bg-white px-3 py-2.5";
const card = "rounded-2xl border border-tn-border bg-white p-5";
const TransportAreaMap = dynamic(() => import("./GoogleTransportAreaMap"), {
  ssr: false,
  loading: () => <div className="grid h-64 place-items-center rounded-lg bg-slate-100 text-sm text-tn-muted" role="status">Loading boundary map…</div>,
});

function Field({ label, name, value, options, type = "text", required = false, placeholder, minLength, maxLength, pattern, inputMode, onChange }) {
  return (
    <label className="grid gap-1.5 text-sm font-medium">
      {label}
      {options ? (
        <select name={name} required={required} defaultValue={value ?? ""} className={control}>
          <option value="">Select</option>
          {options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
        </select>
      ) : type === "textarea" ? (
        <textarea name={name} required={required} defaultValue={value ?? ""} rows={4} className={control} />
      ) : (
        <input name={name} type={type} required={required} defaultValue={value ?? ""} placeholder={placeholder}
          min={type === "number" ? 0 : undefined} minLength={minLength} maxLength={maxLength} pattern={pattern} inputMode={inputMode} onChange={onChange} className={control} />
      )}
    </label>
  );
}

function Check({ name, children, checked }) {
  return <label className="flex items-center gap-2 text-sm"><input name={name} type="checkbox" defaultChecked={checked} />{children}</label>;
}

function ConfigForm({ title, onSave, children, submitLabel = "Save" }) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setMessage("");
    setError(false);
    try {
      await onSave(new FormData(event.currentTarget));
      setMessage("Saved.");
    } catch (failure) {
      setError(true);
      setMessage(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className={card}>
      <h2 className="mb-4 text-lg font-bold text-tn-blue-deep">{title}</h2>
      <fieldset disabled={saving} className="grid gap-3">
        {children}
        <button type="submit" className="tn-btn tn-btn-primary w-fit">{saving ? "Saving…" : submitLabel}</button>
      </fieldset>
      {message && <p role={error ? "alert" : "status"} className={error ? "mt-2 text-sm text-red-700" : "mt-2 text-sm text-tn-green-deep"}>{message}</p>}
    </form>
  );
}

function numberOrNull(form, name) {
  return form.get(name) === "" ? null : Number(form.get(name));
}

function readJson(form, name, fallback) {
  const text = form.get(name);
  if (!text) return fallback;
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Enter valid JSON.");
  }
}

const statusOptions = [["pending", "Pending"], ["verified", "Verified"], ["rejected", "Rejected"]];

function VerificationForm({ title, record, path, save, children }) {
  return (
    <ConfigForm title={title} onSave={(form) => save(path, {
      verification: form.get("verification"), active: form.has("active"),
    }, "PATCH")}>
      {children}
      <Field label="Verification" name="verification" options={statusOptions} value={record.verification} required />
      <Check name="active" checked={record.active}>Active</Check>
    </ConfigForm>
  );
}

function ServiceAreaForm({ cityKey, area, save }) {
  const [boundaryText, setBoundaryText] = useState(() => JSON.stringify(area?.boundary || {}, null, 2));
  const [mapMessage, setMapMessage] = useState("");
  function normalizeBoundary(value) {
    if (value?.type === "Polygon") return value;
    if (value?.type === "Feature" && value.geometry?.type === "Polygon") return value.geometry;
    if (value?.type === "FeatureCollection") {
      const polygon = value.features?.find((feature) => feature?.geometry?.type === "Polygon")?.geometry;
      if (polygon) return polygon;
    }
    return value;
  }
  const draftBoundary = useMemo(() => {
    try {
      const parsed = normalizeBoundary(JSON.parse(boundaryText));
      if (parsed?.type === "Polygon" && Array.isArray(parsed.coordinates)) return parsed;
    } catch {
      // Keep the last valid boundary visible while the JSON is being edited.
    }
    return area?.boundary;
  }, [area?.boundary, boundaryText]);

  useEffect(() => {
    setBoundaryText(JSON.stringify(area?.boundary || {}, null, 2));
    setMapMessage("");
  }, [cityKey, area?.boundary]);

  function validateBoundary(value) {
    const normalized = normalizeBoundary(value);
    const ring = normalized?.type === "Polygon" ? normalized.coordinates?.[0] : null;
    if (!Array.isArray(ring) || ring.length < 4 || JSON.stringify(ring[0]) !== JSON.stringify(ring[ring.length - 1])) {
      throw new Error("Draw a closed polygon with at least three boundary points.");
    }
    if (ring.some((point) => !Array.isArray(point) || point.length !== 2 || !Number.isFinite(Number(point[0])) || !Number.isFinite(Number(point[1])))) {
      throw new Error("Every boundary point must be [longitude, latitude].");
    }
    if (ring.some(([longitude, latitude]) => Number(longitude) < -180 || Number(longitude) > 180 || Number(latitude) < -90 || Number(latitude) > 90)) {
      throw new Error("Boundary coordinates must use valid longitude and latitude ranges.");
    }
    return normalized;
  }

  return (
    <ConfigForm title="Service area — Save Service Area" submitLabel="Save Service Area" onSave={(form) => save(`/service-areas/${encodeURIComponent(cityKey)}`, {
      boundary: validateBoundary(JSON.parse(boundaryText)), active: form.has("active"),
    })}>
      <TransportAreaMap cityKey={cityKey} boundary={draftBoundary} onApply={(value) => {
        setBoundaryText(JSON.stringify(value, null, 2));
        setMapMessage("Map boundary applied to draft. Review it and click Save.");
      }} />
      {mapMessage && <p role="status" className="text-sm text-tn-green-deep">{mapMessage}</p>}
      <details className="rounded-xl border border-tn-border bg-slate-50 p-3">
        <summary className="cursor-pointer text-sm font-semibold">Advanced Settings: GeoJSON polygon</summary>
        <label className="mt-3 grid gap-1.5 text-sm font-medium">GeoJSON polygon (longitude, latitude)
          <textarea name="boundary" required value={boundaryText} onChange={(event) => setBoundaryText(event.target.value)} rows={6} className={control} />
        </label>
      </details>
      <Check name="active" checked={area?.active}>Enable service area</Check>
    </ConfigForm>
  );
}

const money = (minor = 0, currency = "INR") => new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(Number(minor || 0) / 100);
const rupees = (minor = 0) => (Number(minor || 0) / 100).toFixed(2);

function FareSettings({ config, labelFor, save }) {
  const areas = config.serviceAreas ?? [];
  const types = config.vehicleTypes ?? [];
  const rows = areas.flatMap((area) => area.options.map((option) => ({ cityKey: area.cityKey, vehicleTypeId: option.vehicleTypeId, fare: option.fareRule })));
  const [cityKey, setCityKey] = useState("");
  const [vehicleTypeId, setVehicleTypeId] = useState("");
  const [form, setForm] = useState({ start: "0", perKm: "0", minimum: "0", helper: "0", currency: "INR", active: true, extras: "[]" });
  const [distance, setDistance] = useState("8");
  const [includeHelper, setIncludeHelper] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const selectedType = types.find((type) => String(type.id) === String(vehicleTypeId));

  function optionFor(nextCity, nextType) {
    return areas.find((area) => area.cityKey === nextCity)?.options.find((option) => String(option.vehicleTypeId) === String(nextType));
  }

  function selectFare(nextCity, nextType) {
    const fare = optionFor(nextCity, nextType)?.fareRule;
    setCityKey(nextCity); setVehicleTypeId(String(nextType || ""));
    setForm({ start: rupees(fare?.startingMinor), perKm: rupees(fare?.perKmMinor), minimum: rupees(fare?.minimumMinor), helper: rupees(fare?.helperMinor), currency: fare?.currency || "INR", active: fare?.active ?? true, extras: JSON.stringify(fare?.otherCharges || [], null, 2) });
    setIncludeHelper(false); setMessage(""); setError("");
  }

  useEffect(() => { if (!cityKey && rows[0]) selectFare(rows[0].cityKey, rows[0].vehicleTypeId); }, [rows.length]);
  function change(name, value) { setForm((current) => ({ ...current, [name]: value })); setMessage(""); setError(""); }
  function minor(value, label) { const amount = Number(value); if (!Number.isFinite(amount) || amount < 0) throw new Error(`${label} must be zero or greater.`); return Math.round(amount * 100); }
  function previewFare() {
    const start = Number(form.start) || 0; const perKm = Number(form.perKm) || 0; const minimum = Number(form.minimum) || 0;
    const helper = selectedType?.requiresGoods && includeHelper ? Number(form.helper) || 0 : 0;
    let extras = 0; try { extras = JSON.parse(form.extras || "[]").reduce((sum, item) => sum + Number(item.amountMinor || 0) / 100, 0); } catch { /* backend validates JSON on save */ }
    const distanceCharge = perKm * Math.max(0, Number(distance) || 0); const base = Math.max(minimum, start + distanceCharge);
    return { distanceCharge, adjustment: Math.max(0, minimum - start - distanceCharge), helper, total: base + helper + extras };
  }
  async function submit(event) {
    event.preventDefault(); if (!cityKey || !vehicleTypeId) return;
    try {
      const values = { startingMinor: minor(form.start, "Starting fare"), perKmMinor: minor(form.perKm, "Per-km rate"), minimumMinor: minor(form.minimum, "Minimum fare"), helperMinor: selectedType?.requiresGoods ? minor(form.helper, "Helper charge") : 0, otherCharges: JSON.parse(form.extras || "[]"), currency: form.currency, active: Boolean(form.active) };
      if (!optionFor(cityKey, vehicleTypeId)) await save(`/service-areas/${encodeURIComponent(cityKey)}/vehicles/${vehicleTypeId}`, { active: true });
      await save(`/service-areas/${encodeURIComponent(cityKey)}/vehicles/${vehicleTypeId}/fare`, values); setMessage("Fare settings saved successfully.");
    } catch (failure) { setError(failure.message); }
  }
  const preview = previewFare();
  return (
    <section className={`${card} lg:col-span-2`}>
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold text-tn-blue-deep">Fare Settings</h2><p className="mt-1 text-sm text-tn-muted">Manage city-wise fares in rupees. Backend stores paise and calculates the final quote.</p></div><span className="rounded-full bg-tn-blue/10 px-3 py-1 text-xs font-semibold text-tn-blue">Dynamic pricing</span></div>
      <div className="mt-4 overflow-x-auto rounded-xl border border-tn-border"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-slate-50"><tr>{["City", "Vehicle Type", "Starting Fare", "Per KM", "Minimum Fare", "Helper", "Status", "Last Updated", ""].map((heading) => <th key={heading} className="px-3 py-2 font-semibold">{heading}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={`${row.cityKey}-${row.vehicleTypeId}`} className="border-t border-tn-border"><td className="px-3 py-2">{config.cities.find((city) => city.key === row.cityKey)?.name || row.cityKey}</td><td className="px-3 py-2">{labelFor(types.find((type) => type.id === row.vehicleTypeId)?.subcategoryId)}</td><td className="px-3 py-2">{money(row.fare?.startingMinor)}</td><td className="px-3 py-2">{money(row.fare?.perKmMinor)}</td><td className="px-3 py-2">{money(row.fare?.minimumMinor)}</td><td className="px-3 py-2">{money(row.fare?.helperMinor)}</td><td className="px-3 py-2">{row.fare?.active ? "Active" : "Inactive"}</td><td className="px-3 py-2">{row.fare?.updatedAt ? new Date(row.fare.updatedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "Not configured"}</td><td className="px-3 py-2"><button type="button" className="font-semibold text-tn-blue" onClick={() => selectFare(row.cityKey, row.vehicleTypeId)}>Edit</button></td></tr>)}{rows.length === 0 && <tr><td colSpan="9" className="px-3 py-5 text-center text-tn-muted">No city vehicle options configured yet.</td></tr>}</tbody></table></div>
      <form onSubmit={submit} className="mt-5 grid gap-4 rounded-xl border border-tn-border bg-slate-50 p-4"><div className="grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm font-semibold">Service city<select className={control} value={cityKey} onChange={(event) => selectFare(event.target.value, vehicleTypeId)} required><option value="">Select city</option>{areas.map((area) => <option key={area.cityKey} value={area.cityKey}>{config.cities.find((city) => city.key === area.cityKey)?.name || area.cityKey}</option>)}</select></label><label className="grid gap-1 text-sm font-semibold">Vehicle type<select className={control} value={vehicleTypeId} onChange={(event) => selectFare(cityKey, event.target.value)} required><option value="">Select vehicle</option>{types.map((type) => <option key={type.id} value={type.id}>{labelFor(type.subcategoryId)}</option>)}</select></label></div><div className="grid gap-3 sm:grid-cols-4"><label className="grid gap-1 text-sm font-semibold">Starting fare (₹)<input className={control} type="number" min="0" step="0.01" value={form.start} onChange={(event) => change("start", event.target.value)} required /></label><label className="grid gap-1 text-sm font-semibold">Per KM rate (₹)<input className={control} type="number" min="0" step="0.01" value={form.perKm} onChange={(event) => change("perKm", event.target.value)} required /></label><label className="grid gap-1 text-sm font-semibold">Minimum fare (₹)<input className={control} type="number" min="0" step="0.01" value={form.minimum} onChange={(event) => change("minimum", event.target.value)} required /></label><label className="grid gap-1 text-sm font-semibold">Helper charge (₹)<input className={control} type="number" min="0" step="0.01" value={form.helper} onChange={(event) => change("helper", event.target.value)} required /></label></div><div className="grid gap-3 sm:grid-cols-3"><label className="grid gap-1 text-sm font-semibold">Currency<input className={control} value={form.currency} maxLength="3" onChange={(event) => change("currency", event.target.value.toUpperCase())} required /></label><label className="grid gap-1 text-sm font-semibold">Extra charges JSON (paise)<textarea className={control} rows="2" value={form.extras} onChange={(event) => change("extras", event.target.value)} /></label><label className="flex items-center gap-2 pt-6 text-sm font-semibold"><input type="checkbox" checked={form.active} onChange={(event) => change("active", event.target.checked)} /> Active fare</label></div>{selectedType?.requiresGoods && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeHelper} onChange={(event) => setIncludeHelper(event.target.checked)} /> Include helper in preview</label>}<div className="grid gap-3 rounded-xl border border-tn-blue/20 bg-white p-3"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Fare preview</h3><label className="text-sm">Sample distance (km)<input className="ml-2 w-24 rounded-lg border border-tn-border px-2 py-1" type="number" min="0" step="0.01" value={distance} onChange={(event) => setDistance(event.target.value)} /></label></div><div className="grid gap-1 text-sm sm:grid-cols-4"><span>Starting: <strong>{money(Math.round(Math.max(0, Number(form.start) || 0) * 100))}</strong></span><span>Distance: <strong>{money(Math.round(preview.distanceCharge * 100))}</strong></span><span>Minimum adjustment: <strong>{money(Math.round(preview.adjustment * 100))}</strong></span><span>Helper: <strong>{money(Math.round(preview.helper * 100))}</strong></span></div><p className="border-t border-tn-border pt-2 text-lg font-bold">Final estimated fare: {money(Math.round(preview.total * 100))}</p></div><button type="submit" className="tn-btn tn-btn-primary w-fit">Save Changes</button>{message && <p role="status" className="text-sm text-tn-green-deep">{message}</p>}{error && <p role="alert" className="text-sm text-red-700">{error}</p>}</form>
    </section>
  );
}

function FeeTaxSettings({ config, save }) {
  const configs = config.feeTaxConfigs ?? [];
  const areas = config.serviceAreas ?? [];
  const types = config.vehicleTypes ?? [];
  const [scope, setScope] = useState("global");
  const [form, setForm] = useState({ feeEnabled: false, feeType: "fixed", feeValue: "0", feePercent: "0", taxEnabled: false, taxName: "Tax", taxPercent: "0", taxBase: "ride_plus_platform" });
  const [message, setMessage] = useState(""); const [error, setError] = useState("");
  const selected = configs.find((item) => item.scope === scope)?.config;
  const scopeOptions = [["global", "Global default"], ...areas.map((area) => [`city:${area.cityKey}`, `City: ${config.cities.find((city) => city.key === area.cityKey)?.name || area.cityKey}`]), ...types.map((type) => [`vehicle:${type.id}`, `Vehicle: ${transportVehicleLabel(type.subcategory?.label || `Vehicle ${type.id}`)}`]), ...areas.flatMap((area) => types.map((type) => [`city:${area.cityKey}:vehicle:${type.id}`, `${config.cities.find((city) => city.key === area.cityKey)?.name || area.cityKey} + vehicle ${type.id}`]))];
  useEffect(() => {
    const value = selected || {};
    setForm({ feeEnabled: Boolean(value.platformFee?.enabled), feeType: value.platformFee?.type || "fixed", feeValue: ((value.platformFee?.valueMinor || 0) / 100).toFixed(2), feePercent: ((value.platformFee?.percentBps || 0) / 100).toFixed(2), taxEnabled: Boolean(value.tax?.enabled), taxName: value.tax?.name || "Tax", taxPercent: ((value.tax?.percentBps || 0) / 100).toFixed(2), taxBase: value.tax?.base || "ride_plus_platform" });
  }, [scope, selected]);
  const update = (name, value) => { setForm((current) => ({ ...current, [name]: value })); setMessage(""); setError(""); };
  async function submit(event) {
    event.preventDefault(); setError("");
    const feeValue = Number(form.feeValue); const feePercent = Number(form.feePercent); const taxPercent = Number(form.taxPercent);
    if ([feeValue, feePercent, taxPercent].some((value) => !Number.isFinite(value) || value < 0) || taxPercent > 100 || feePercent > 100) return setError("Amounts and percentages must be between 0 and 100.");
    try { await save(`/fee-tax/${encodeURIComponent(scope)}`, { platformFee: { enabled: form.feeEnabled, type: form.feeType, valueMinor: Math.round(feeValue * 100), percentBps: Math.round(feePercent * 100) }, tax: { enabled: form.taxEnabled, name: form.taxName.trim() || "Tax", percentBps: Math.round(taxPercent * 100), base: form.taxBase } }); setMessage("Platform fee and tax settings saved successfully."); } catch (failure) { setError(failure.message); }
  }
  return <section className={`${card} lg:col-span-2`}><div><h2 className="text-lg font-bold text-tn-blue-deep">Platform Fee &amp; Tax Settings</h2><p className="mt-1 text-sm text-tn-muted">Disabled by default. More specific city and vehicle settings override the global default.</p></div><form onSubmit={submit} className="mt-4 grid gap-4 rounded-xl border border-tn-border bg-slate-50 p-4"><label className="grid gap-1 text-sm font-semibold">Configuration scope<select className={control} value={scope} onChange={(event) => setScope(event.target.value)}>{scopeOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><div className="grid gap-3 sm:grid-cols-4"><label className="flex items-center gap-2 text-sm font-semibold pt-6"><input type="checkbox" checked={form.feeEnabled} onChange={(event) => update("feeEnabled", event.target.checked)} /> Enable platform fee</label><label className="grid gap-1 text-sm font-semibold">Fee type<select className={control} value={form.feeType} onChange={(event) => update("feeType", event.target.value)}><option value="fixed">Fixed amount</option><option value="percentage">Percentage</option></select></label><label className="grid gap-1 text-sm font-semibold">Fixed fee (₹)<input className={control} type="number" min="0" step="0.01" value={form.feeValue} onChange={(event) => update("feeValue", event.target.value)} /></label><label className="grid gap-1 text-sm font-semibold">Fee percentage<input className={control} type="number" min="0" max="100" step="0.01" value={form.feePercent} onChange={(event) => update("feePercent", event.target.value)} /></label></div><div className="grid gap-3 sm:grid-cols-4"><label className="flex items-center gap-2 text-sm font-semibold pt-6"><input type="checkbox" checked={form.taxEnabled} onChange={(event) => update("taxEnabled", event.target.checked)} /> Enable tax</label><label className="grid gap-1 text-sm font-semibold">Tax name<input className={control} maxLength="80" value={form.taxName} onChange={(event) => update("taxName", event.target.value)} /></label><label className="grid gap-1 text-sm font-semibold">Tax percentage<input className={control} type="number" min="0" max="100" step="0.01" value={form.taxPercent} onChange={(event) => update("taxPercent", event.target.value)} /></label><label className="grid gap-1 text-sm font-semibold">Tax calculation base<select className={control} value={form.taxBase} onChange={(event) => update("taxBase", event.target.value)}><option value="platform_only">Platform fee only</option><option value="ride_only">Ride fare only</option><option value="ride_plus_platform">Ride fare + platform fee</option></select></label></div><button type="submit" className="tn-btn tn-btn-primary w-fit">Save Fee &amp; Tax Settings</button>{message && <p role="status" className="text-sm text-tn-green-deep">{message}</p>}{error && <p role="alert" className="text-sm text-red-700">{error}</p>}</form></section>;
}

export function AddTransportDriver({ config, save, onCreated }) {
  const vehicleTypes = config.vehicleTypes ?? [];
  const categories = config.categories ?? [];
  const options = vehicleTypes.map((type) => [type.id, categories.find((category) => category.id === type.subcategoryId)?.label || `Vehicle ${type.id}`]);
  return <ConfigForm title="Add Transport Driver" submitLabel="Create Driver & Vehicle" onSave={async (form) => {
    const vehicleTypeId = Number(form.get("vehicleTypeId"));
    const selectedVehicleType = vehicleTypes.find((type) => Number(type.id) === vehicleTypeId);
    const selectedSubcategory = categories.find((category) => category.id === selectedVehicleType?.subcategoryId);
    const transportCategory = categories.find((category) => category.id === selectedSubcategory?.parentId && !category.parentId)?.label
      || categories.find((category) => !category.parentId && category.label === "Transport Services")?.label
      || categories.find((category) => !category.parentId && category.bookingType === "transport")?.label
      || "Transport Services";
    const mobileNumber = String(form.get("mobileNumber") || "").trim();
    const whatsappNumber = String(form.get("whatsappNumber") || mobileNumber).trim();
    const registrationNumber = String(form.get("registrationNumber") || "").replace(/[\s-]+/g, "").toUpperCase();
    if (!/^\d{10}$/.test(mobileNumber) || !/^\d{10}$/.test(whatsappNumber)) throw new Error("Mobile and WhatsApp numbers must contain exactly 10 digits.");
    if (!/^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/.test(registrationNumber)) throw new Error("Enter a valid vehicle number, for example MP09AB1234.");
    const vehicleName = options.find(([id]) => String(id) === String(vehicleTypeId))?.[1] || "Transport vehicle";
    const vendorInput = { name: form.get("name"), category: transportCategory, subcategories: [vehicleName], zone: form.get("city"), rating: 0, jobs: 0, status: "online", distanceKm: 0, price: 0, badge: "", mobileNumber, whatsappNumber, city: form.get("city"), availabilityStatus: "available" };
    let vendorId;
    try {
      const vendorResponse = await apiJson("/api/v1/admin/vendors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(vendorInput) });
      vendorId = vendorResponse.data.id;
    } catch (failure) {
      if (failure.status !== 409) throw failure;
      const existing = await apiJson("/api/v1/admin/vendors");
      const match = (existing.data || []).find((item) => item.name?.trim().toLowerCase() === String(vendorInput.name).trim().toLowerCase()
        && item.mobileNumber === vendorInput.mobileNumber && item.city?.toLowerCase() === vendorInput.city.toLowerCase());
      if (!match) throw failure;
      vendorId = match.id;
    }
    const vehicle = await save(`/vendors/${vendorId}/vehicles`, { vehicleTypeId, registrationNumber, passengerCapacity: form.get("passengerCapacity") ? Number(form.get("passengerCapacity")) : null, loadingCapacityKg: form.get("loadingCapacityKg") ? Number(form.get("loadingCapacityKg")) : null }, "POST");
    await save(`/vendors/${vendorId}/verification`, { verification: "verified" }, "PUT");
    await save(`/vehicles/${vehicle.data.id}/verification`, { verification: "verified", active: true }, "PATCH");
    if (onCreated) onCreated();
  }}>
    <div className="grid gap-3 sm:grid-cols-2"><Field name="name" label="Driver/vendor name" required /><Field name="mobileNumber" label="Mobile number" type="tel" inputMode="numeric" placeholder="10-digit mobile number" minLength={10} maxLength={10} pattern="[0-9]{10}" required onChange={(event) => { event.target.value = event.target.value.replace(/\D/g, "").slice(0, 10); }} /><Field name="whatsappNumber" label="WhatsApp number" type="tel" inputMode="numeric" placeholder="10-digit WhatsApp number" minLength={10} maxLength={10} pattern="[0-9]{10}" required onChange={(event) => { event.target.value = event.target.value.replace(/\D/g, "").slice(0, 10); }} /><Field name="city" label="Service city" options={(config.cities ?? []).map((city) => [city.name, city.name])} required /><Field name="vehicleTypeId" label="Vehicle type" options={options} required /><Field name="registrationNumber" label="Vehicle registration number" placeholder="MP09AB1234" minLength={9} maxLength={11} pattern="[A-Za-z]{2}[0-9]{1,2}[A-Za-z]{0,3}[0-9]{4}" required onChange={(event) => { event.target.value = event.target.value.replace(/[\s-]+/g, "").toUpperCase(); }} /><Field name="passengerCapacity" label="Passenger capacity" type="number" /><Field name="loadingCapacityKg" label="Loading capacity (kg)" type="number" /></div>
    <p className="text-xs text-tn-muted">Admin-created drivers are verified and active automatically. They can be assigned to matching vehicle bookings immediately.</p>
  </ConfigForm>;
}

export function AdminTransportClient() {
  const [config, setConfig] = useState(null);
  const [vendors, setVendors] = useState([]);
  const [transportVendors, setTransportVendors] = useState([]);
  const [vendorId, setVendorId] = useState("");
  const [cityKey, setCityKey] = useState("");
  const [subcategoryId, setSubcategoryId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async (signal) => {
    const [configuration, vendorList, transportVendorList] = await Promise.all([
      apiJson(`${base}/configuration`, { signal }),
      apiJson("/api/v1/admin/vendors", { signal }),
      apiJson(`${base}/vendors`, { signal }),
    ]);
    setConfig(configuration.data);
    setVendors(vendorList.data);
    setTransportVendors(transportVendorList.data);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal).then(() => setError("")).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [refresh]);


  async function save(path, values, method = "PUT") {
    const response = await apiJson(`${base}${path}`, {
      method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
    });
    await refresh();
    return response;
  }

  const categories = config?.categories ?? [];
  const vehicleTypes = config?.vehicleTypes ?? [];
  const cityOptions = config?.cities.map((city) => [city.key, city.name]) ?? [];
  const labelFor = (id) => transportVehicleLabel(categories.find((category) => category.id === id)?.label || "Vehicle");
  const vehicleOptions = vehicleTypes.map((type) => [type.id, labelFor(type.subcategoryId)]);
  const area = config?.serviceAreas.find((item) => item.cityKey === cityKey);
  const type = vehicleTypes.find((item) => String(item.subcategoryId) === subcategoryId);
  const option = area?.options.find((item) => item.vehicleTypeId === type?.id);
  const vendor = transportVendors.find((item) => String(item.id) === vendorId);
  const cityPath = `/service-areas/${encodeURIComponent(cityKey)}`;
  const vehiclePath = `${cityPath}/vehicles/${type?.id}`;
  const transportSubcategories = categories.filter((category) => category.parentId &&
    (category.bookingType === "transport" ||
      categories.some((parent) => parent.id === category.parentId && parent.bookingType === "transport")));

  return (
    <AdminShell title="Transport Management" active="/admin/transport">
      <Link href="/admin/transport/bookings" className="tn-btn tn-btn-primary mb-4">Transport bookings</Link>
      {error && <p role="alert" className="mb-4 text-sm text-red-700">{error}</p>}
      {!config && !error && <p role="status">Loading transport configuration…</p>}
      {config && (
        <div className="grid gap-5 lg:grid-cols-2">
          <ConfigForm key={categoryId} title="Catalog booking type" onSave={(form) => save(
            `/categories/${form.get("category")}/booking-type`, { bookingType: form.get("bookingType") },
          )}>
            <label className="grid gap-1.5 text-sm font-medium">Category
              <select name="category" required className={control} value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                <option value="">Select category</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
              </select>
            </label>
            <Field name="bookingType" label="Booking type" required
              value={categories.find((category) => String(category.id) === categoryId)?.bookingType ?? "service"}
              options={[["service", "Service"], ["transport", "Transport"]]} />
          </ConfigForm>
          <div className={card}>
            <h2 className="mb-4 text-lg font-bold text-tn-blue-deep">City and vehicle</h2>
            <div className="grid gap-3">
              <label className="grid gap-1.5 text-sm font-medium">City
                <select className={control} value={cityKey} onChange={(event) => setCityKey(event.target.value)}>
                  <option value="">Select city</option>
                  {cityOptions.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-medium">Transport subcategory
                <select className={control} value={subcategoryId} onChange={(event) => setSubcategoryId(event.target.value)}>
                  <option value="">Select vehicle subcategory</option>
                  {transportSubcategories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
                </select>
              </label>
            </div>
          </div>
          {cityKey && <ServiceAreaForm key={cityKey} cityKey={cityKey} area={area} save={save} />}
          <FareSettings config={config} labelFor={labelFor} save={save} />
          <FeeTaxSettings config={config} save={save} />
          {subcategoryId && <ConfigForm key={subcategoryId} title="Vehicle type" onSave={(form) => save(
            `/vehicle-types/${subcategoryId}`, {
              description: form.get("description"), image: form.get("image"),
              displayOrder: Number(form.get("displayOrder") || 0),
              passengerCapacity: numberOrNull(form, "passengers"), loadingCapacityKg: numberOrNull(form, "loading"),
              requiresGoods: form.has("goods"), active: form.has("active"),
            },
          )}>
              <Field name="description" label="Description" value={type?.description} />
              <Field name="displayOrder" label="Display order" type="number" value={type?.displayOrder ?? 0} />
            <Field name="image" label="Image URL" value={type?.image} />
            <Field name="passengers" label="Passenger capacity" type="number" value={type?.passengerCapacity} />
            <Field name="loading" label="Loading capacity (kg)" type="number" value={type?.loadingCapacityKg} />
            <Check name="goods" checked={type?.requiresGoods}>Require loading details</Check>
            <Check name="active" checked={type?.active}>Enable vehicle type</Check>
          </ConfigForm>}
          {area && type && <ConfigForm key={vehiclePath} title="Vehicle availability in city" onSave={(form) => save(vehiclePath, {
            active: form.has("active"),
          })}>
            <Check name="active" checked={option?.active}>Enable this vehicle in the selected city</Check>
          </ConfigForm>}
          <div className={card}>
            <h2 className="mb-4 text-lg font-bold text-tn-blue-deep">Existing transport vendor</h2>
            <label className="grid gap-1.5 text-sm font-medium">Vendor
              <select className={control} value={vendorId} onChange={(event) => setVendorId(event.target.value)}>
                <option value="">Select existing vendor</option>
                {vendors.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.city || "Select city in Vendors"}</option>)}
              </select>
            </label>
            <Link href="/admin/vendors" className="mt-3 inline-block text-sm font-semibold text-tn-blue">Manage vendor contact and availability</Link>
          </div>
          {vendorId && <>
            <ConfigForm key={`verify-${vendorId}`} title="Transport vendor verification" onSave={(form) => save(
              `/vendors/${vendorId}/verification`, { verification: form.get("verification"), licence: readJson(form, "licence") },
            )}>
              <Field label="Verification" name="verification" options={statusOptions} value={vendor?.transportVerification ?? "pending"} required />
              <Field label="Licence metadata (JSON)" name="licence" type="textarea" value={vendor?.transportLicence ? JSON.stringify(vendor.transportLicence, null, 2) : ""} />
            </ConfigForm>
            <ConfigForm key={`new-vehicle-${vendorId}`} title="Register vendor vehicle" onSave={(form) => save(
              `/vendors/${vendorId}/vehicles`, {
                vehicleTypeId: Number(form.get("vehicle")), registrationNumber: form.get("registration"),
                image: form.get("image"), passengerCapacity: numberOrNull(form, "passengers"),
                loadingCapacityKg: numberOrNull(form, "loading"), documents: readJson(form, "documents"),
              }, "POST",
            )}>
              <Field name="vehicle" label="Vehicle type" options={vehicleOptions} required />
              <Field name="registration" label="Registration number" required />
              <Field name="image" label="Image URL" />
              <Field name="passengers" label="Passenger capacity" type="number" />
              <Field name="loading" label="Loading capacity (kg)" type="number" />
              <Field name="documents" label="Registration, insurance and permit metadata (JSON)" type="textarea" />
            </ConfigForm>
            {vendor?.transportVehicles.map((vehicle) => (
              <VerificationForm key={vehicle.id} title={`Verify ${vehicle.registrationNumber}`} record={vehicle}
                path={`/vehicles/${vehicle.id}/verification`} save={save}>
                <pre className="whitespace-pre-wrap break-all text-sm">{vehicle.documents ? JSON.stringify(vehicle.documents, null, 2) : "No vehicle document metadata on file."}</pre>
              </VerificationForm>
            ))}
          </>}
        </div>
      )}
    </AdminShell>
  );
}
