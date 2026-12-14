"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, CarFront, CheckCircle2, ChevronRight, Eye, MapPin, Pencil, Phone, ShieldCheck, Trash2, Users, WalletCards } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { AddTransportDriver } from "@/components/AdminTransportClient";
import { apiJson } from "@/lib/api";
import { transportVehicleLabel } from "@/lib/transport";
import { GoogleBaseLocationPicker } from "@/components/GoogleBaseLocationPicker";

const base = "/api/v1/admin/transport";

function vehicleLabel(vehicle) {
  return transportVehicleLabel(vehicle?.vehicleType?.subcategory?.label || vehicle?.vehicleType?.name || "Transport vehicle");
}

function walletLabel(wallet) {
  if (!wallet) return "Not created";
  const available = Math.max(0, Number(wallet.balanceMinor || 0) - Number(wallet.reservedMinor || 0)) / 100;
  return `${wallet.active ? "Active" : "Paused"} · ₹${available.toLocaleString("en-IN", { minimumFractionDigits: 2 })} available`;
}

function vehicleImage(vehicle) {
  const name = vehicleLabel(vehicle).toLowerCase();
  if (name.includes("loading")) return "/vehicles/loading-auto.png";
  if (name.includes("e-rickshaw") || name.includes("e rickshaw")) return "/vehicles/e-rickshaw.png";
  if (name.includes("auto")) return "/vehicles/auto-rickshaw.png";
  if (name.includes("cab") || name.includes("taxi")) return "/vehicles/cab.png";
  return "/categories/transport-lineup.png";
}

function initials(name) {
  return String(name || "TN").split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "TN";
}

function SummaryCard({ icon: Icon, label, value, tone }) {
  return <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-tn-border bg-white p-3 shadow-[0_8px_24px_rgba(13,38,96,0.06)]"><span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tone}`}><Icon size={19} /></span><div className="min-w-0"><strong className="block truncate text-lg font-extrabold text-tn-blue-deep">{value}</strong><span className="block truncate text-[11px] font-semibold text-tn-muted">{label}</span></div></div>;
}

function driverBookingSummary(booking) {
  const trip = booking.trip || {};
  const pickup = trip.pickupLabel || trip.pickupAddress || "Pickup unavailable";
  const drop = trip.dropLabel || trip.dropAddress || "Drop unavailable";
  return { pickup, drop, vehicle: trip.vehicleName || "Transport vehicle" };
}

function DriverBookings({ driverId }) {
  const [result, setResult] = useState(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setError("");
    apiJson(`${base}/bookings?vendorId=${encodeURIComponent(driverId)}&page=${page}&pageSize=10`, { signal: controller.signal })
      .then((response) => setResult(response.data))
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [driverId, page]);

  if (error) return <p role="alert" className="mt-5 text-sm text-red-700">Unable to load driver bookings: {error}</p>;
  if (!result) return <p role="status" className="mt-5 text-sm text-tn-muted">Loading driver bookingsâ€¦</p>;
  const totalPages = Math.max(1, Math.ceil(result.total / (result.pageSize || 10)));

  return <section className="mt-5 border-t border-tn-border pt-4">
    <div className="flex items-center justify-between gap-2">
      <h3 className="font-bold text-tn-blue-deep">Booking history</h3>
      <span className="text-xs text-tn-muted">{result.total} booking{result.total === 1 ? "" : "s"}</span>
    </div>
    {result.bookings.length === 0 ? <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-tn-muted">No bookings assigned to this driver yet.</p> : <div className="mt-3 grid gap-2">
      {result.bookings.map((booking) => {
        const summary = driverBookingSummary(booking);
        return <div key={booking.id} className="rounded-xl border border-tn-border bg-slate-50 p-3 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-semibold text-tn-blue-deep">{summary.vehicle}</p><p className="text-xs text-tn-muted">{booking.customerName || "Customer"} Â· {new Date(booking.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p></div><span className="rounded-full border border-tn-border bg-white px-2 py-1 text-xs font-semibold capitalize">{String(booking.status || "requested").replaceAll("_", " ")}</span></div>
          <p className="mt-2 break-words"><strong>Pickup:</strong> {summary.pickup}</p><p className="break-words"><strong>Drop:</strong> {summary.drop}</p>
        </div>;
      })}
    </div>}
    {totalPages > 1 && <div className="mt-3 flex items-center justify-between gap-2 text-xs"><button type="button" className="rounded-lg border border-tn-border px-3 py-2 font-semibold disabled:opacity-50" disabled={page === 1} onClick={() => setPage((current) => current - 1)}>Previous</button><span>Page {page} of {totalPages}</span><button type="button" className="rounded-lg border border-tn-border px-3 py-2 font-semibold disabled:opacity-50" disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)}>Next</button></div>}
  </section>;
}

function DriverModal({ driver, vehicle, config, onClose, onSaved }) {
  const [form, setForm] = useState({ name: driver?.name || "", mobileNumber: driver?.mobileNumber || "", whatsappNumber: driver?.whatsappNumber || driver?.mobileNumber || "", city: driver?.city || "", vehicleTypeId: String(vehicle?.vehicleTypeId || ""), registrationNumber: vehicle?.registrationNumber || "", passengerCapacity: vehicle?.passengerCapacity ?? "", loadingCapacityKg: vehicle?.loadingCapacityKg ?? "", availabilityStatus: driver?.availabilityStatus || "available" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [baseLocation, setBaseLocation] = useState({ address: driver?.baseLocationAddress || "", latitude: driver?.baseLatitude ?? "", longitude: driver?.baseLongitude ?? "", confirmed: Boolean(driver?.baseLocationConfirmed) });
  const [telegramLink, setTelegramLink] = useState("");
  const [linkCopied, setLinkCopied] = useState(false);
  const [automationEnabled, setAutomationEnabled] = useState(Boolean(driver?.automaticRideNotifications));
  const [notificationMethod, setNotificationMethod] = useState(driver?.transportNotificationMethod || (driver?.automaticRideNotifications ? "telegram" : "whatsapp"));
  const [automationMessage, setAutomationMessage] = useState("");
  const vehicleOptions = (config.vehicleTypes || []).map((type) => [type.id, transportVehicleLabel(type.subcategory?.label || config.categories?.find((category) => category.id === type.subcategoryId)?.label || `Vehicle ${type.id}`)]);
  const update = (name, value) => setForm((current) => ({ ...current, [name]: value }));
  async function submit(event) {
    event.preventDefault(); setSaving(true); setError("");
    try {
      if (!/^\d{10}$/.test(form.mobileNumber) || !/^\d{10}$/.test(form.whatsappNumber)) throw new Error("Mobile and WhatsApp numbers must contain exactly 10 digits.");
      const registrationNumber = form.registrationNumber.replace(/[\s-]+/g, "").toUpperCase();
      if (!/^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/.test(registrationNumber)) throw new Error("Enter a valid vehicle number, for example MP09AB1234.");
      await apiJson(`/api/v1/admin/vendors/${driver.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: form.name, mobileNumber: form.mobileNumber, whatsappNumber: form.whatsappNumber, city: form.city, zone: form.city, availabilityStatus: form.availabilityStatus }) });
      await apiJson(`/api/v1/admin/transport/vehicles/${vehicle.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ vehicleTypeId: Number(form.vehicleTypeId), registrationNumber, passengerCapacity: form.passengerCapacity === "" ? null : Number(form.passengerCapacity), loadingCapacityKg: form.loadingCapacityKg === "" ? null : Number(form.loadingCapacityKg) }) });
      await apiJson(`${base}/vendors/${driver.id}/base-location`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(baseLocation.confirmed ? { ...baseLocation, latitude: Number(baseLocation.latitude), longitude: Number(baseLocation.longitude) } : { confirmed: false }) });
      await onSaved();
    } catch (failure) { setError(failure.message); } finally { setSaving(false); }
  }
  async function generateTelegramLink() { setAutomationMessage(""); setLinkCopied(false); try { const response = await apiJson(`${base}/vendors/${driver.id}/telegram/connection-link`, { method: "POST" }); setTelegramLink(response.data.link); } catch (failure) { setAutomationMessage(failure.message); } }
  async function copyTelegramLink() { try { await navigator.clipboard.writeText(telegramLink); setLinkCopied(true); window.setTimeout(() => setLinkCopied(false), 2500); } catch (_failure) { setAutomationMessage("Could not copy the link. Select and copy it manually."); } }
  async function changeNotificationMethod(event) { const method = event.target.value; const enabled = method !== "whatsapp"; setNotificationMethod(method); setAutomationEnabled(enabled); try { await apiJson(`${base}/vendors/${driver.id}/automatic-notifications`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ method }) }); setAutomationMessage(`${method === "telegram" ? "Telegram (Automatic)" : method === "both" ? "Telegram and WhatsApp" : "WhatsApp (Manual)"} selected.`); } catch (failure) { setNotificationMethod(notificationMethod); setAutomationEnabled(notificationMethod !== "whatsapp"); setAutomationMessage(failure.message); } }
  async function toggleAutomation(event) { return changeNotificationMethod({ target: { value: event.target.checked ? "telegram" : "whatsapp" } }); }
  return <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4" role="dialog" aria-modal="true" aria-label="Edit transport driver"><form onSubmit={submit} className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-tn-border bg-white p-6"><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold text-tn-blue-deep">Edit Transport Driver</h2><button type="button" className="rounded-full border px-3 py-1 text-sm" onClick={onClose}>Close</button></div><div className="grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm font-medium">Driver/vendor name<input className="w-full rounded-xl border border-tn-border px-3 py-2.5" required value={form.name} onChange={(event) => update("name", event.target.value)} /></label><label className="grid gap-1 text-sm font-medium">Mobile number<input className="w-full rounded-xl border border-tn-border px-3 py-2.5" required value={form.mobileNumber} onChange={(event) => update("mobileNumber", event.target.value)} /></label><label className="grid gap-1 text-sm font-medium">WhatsApp number<input className="w-full rounded-xl border border-tn-border px-3 py-2.5" value={form.whatsappNumber} onChange={(event) => update("whatsappNumber", event.target.value)} /></label><label className="grid gap-1 text-sm font-medium">Service city<select className="w-full rounded-xl border border-tn-border px-3 py-2.5" required value={form.city} onChange={(event) => update("city", event.target.value)}>{(config.cities || []).map((city) => <option key={city.key} value={city.name}>{city.name}</option>)}</select></label><label className="grid gap-1 text-sm font-medium">Vehicle type<select className="w-full rounded-xl border border-tn-border px-3 py-2.5" required value={form.vehicleTypeId} onChange={(event) => update("vehicleTypeId", event.target.value)}>{vehicleOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label><label className="grid gap-1 text-sm font-medium">Registration number<input className="w-full rounded-xl border border-tn-border px-3 py-2.5" required value={form.registrationNumber} onChange={(event) => update("registrationNumber", event.target.value)} /></label><label className="grid gap-1 text-sm font-medium">Passenger capacity<input className="w-full rounded-xl border border-tn-border px-3 py-2.5" type="number" min="1" value={form.passengerCapacity} onChange={(event) => update("passengerCapacity", event.target.value)} /></label><label className="grid gap-1 text-sm font-medium">Loading capacity (kg)<input className="w-full rounded-xl border border-tn-border px-3 py-2.5" type="number" min="1" value={form.loadingCapacityKg} onChange={(event) => update("loadingCapacityKg", event.target.value)} /></label><label className="grid gap-1 text-sm font-medium">Availability<select className="w-full rounded-xl border border-tn-border px-3 py-2.5" value={form.availabilityStatus} onChange={(event) => update("availabilityStatus", event.target.value)}><option value="available">Available</option><option value="unavailable">Unavailable</option></select></label></div><section className="mt-5 rounded-xl border border-tn-border bg-slate-50 p-4"><h3 className="font-bold text-tn-blue-deep">Automatic assignment setup</h3><p className="mt-1 text-xs text-tn-muted">Select the driver's confirmed base location on Google Maps. It must be inside the active city service area.</p><GoogleBaseLocationPicker address={baseLocation.address} latitude={baseLocation.latitude} longitude={baseLocation.longitude} onChange={(location) => setBaseLocation((current) => ({ ...current, ...location, confirmed: false }))} /><label className="mt-3 flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={baseLocation.confirmed} onChange={(event) => setBaseLocation((current) => ({ ...current, confirmed: event.target.checked }))} /> Location confirmed</label><div className="mt-4 flex flex-wrap items-center gap-3"><button type="button" className="rounded-xl border border-tn-border bg-white px-3 py-2 text-sm font-semibold" onClick={generateTelegramLink}>Generate Telegram connection link</button>{telegramLink && <button type="button" className="rounded-xl border border-tn-border bg-white px-3 py-2 text-sm font-semibold" onClick={copyTelegramLink}>{linkCopied ? "Link copied!" : "Copy Telegram link"}</button>}<fieldset className="grid gap-1 text-sm"><legend className="font-semibold">Notification Method</legend><label className="flex items-center gap-2"><input type="radio" name={`notification-method-${driver.id}`} value="telegram" checked={notificationMethod === "telegram"} onChange={changeNotificationMethod} /> Telegram (Automatic)</label><label className="flex items-center gap-2"><input type="radio" name={`notification-method-${driver.id}`} value="whatsapp" checked={notificationMethod === "whatsapp"} onChange={changeNotificationMethod} /> WhatsApp (Manual)</label><label className="flex items-center gap-2"><input type="radio" name={`notification-method-${driver.id}`} value="both" checked={notificationMethod === "both"} onChange={changeNotificationMethod} /> Both</label></fieldset></div>{telegramLink && <p className="mt-2 break-all rounded-lg bg-white p-2 text-xs">{telegramLink}</p>}{automationMessage && <p className="mt-2 text-sm text-tn-muted">{automationMessage}</p>}</section><button disabled={saving} className="tn-btn tn-btn-primary mt-5" type="submit">{saving ? "Savingâ€¦" : "Save Changes"}</button>{error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}</form></div>;
}

export function AdminTransportDriversClient() {
  const [config, setConfig] = useState(null);
  const [drivers, setDrivers] = useState([]);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [filters, setFilters] = useState({ city: "", vehicleTypeId: "", status: "", search: "" });
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async (signal) => {
    const [configuration, transportDrivers] = await Promise.all([
      apiJson(`${base}/configuration`, { signal }),
      apiJson(`${base}/vendors`, { signal }),
    ]);
    setConfig(configuration.data);
    setDrivers(transportDrivers.data || []);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);
    textNodes.forEach((node) => {
      if (node.nodeValue?.includes("Â·")) node.nodeValue = node.nodeValue.replaceAll("Â·", "\u00b7");
    });
  }, [drivers]);

  async function save(path, values, method = "PUT") {
    const response = await apiJson(`${base}${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    await refresh();
    return response;
  }

  async function deleteVehicle(driver, vehicle) {
    if (!window.confirm(`Delete ${driver.name} and vehicle ${vehicle.registrationNumber}?`)) return;
    try {
      await apiJson(`${base}/vendors/${driver.id}/vehicles/${vehicle.id}`, { method: "DELETE" });
      await refresh();
    } catch (failure) { setError(failure.message); }
  }

  const visibleDrivers = drivers.map((driver) => ({
    ...driver,
    transportVehicles: (driver.transportVehicles || []).filter((vehicle) =>
      (!filters.vehicleTypeId || String(vehicle.vehicleTypeId) === filters.vehicleTypeId) &&
      (!filters.city || String(driver.city || "").toLowerCase() === filters.city.toLowerCase()) &&
      (!filters.status || (filters.status === "active" && vehicle.active) || (filters.status === "inactive" && !vehicle.active) || (filters.status === "available" && driver.availabilityStatus === "available") || (filters.status === "unavailable" && driver.availabilityStatus !== "available") || (filters.status === "verified" && driver.transportVerification === "verified" && vehicle.verification === "verified") || (filters.status === "unverified" && (driver.transportVerification !== "verified" || vehicle.verification !== "verified"))) &&
      (!filters.search || `${driver.name} ${driver.mobileNumber || ""} ${vehicle.registrationNumber || ""}`.toLowerCase().includes(filters.search.toLowerCase()))
    ),
  })).filter((driver) => driver.transportVehicles.length > 0);
  const visibleVehicles = visibleDrivers.reduce((total, driver) => total + driver.transportVehicles.length, 0);
  const selectedVehicle = config?.vehicleTypes?.find((type) => String(type.id) === filters.vehicleTypeId);
  const bannerVehicle = selectedVehicle ? { vehicleType: selectedVehicle } : null;
  const totalWallet = visibleDrivers.reduce((total, driver) => total + Math.max(0, Number(driver.transportWallet?.balanceMinor || 0) - Number(driver.transportWallet?.reservedMinor || 0)), 0) / 100;
  const verifiedDrivers = visibleDrivers.filter((driver) => driver.transportVerification === "verified" && driver.transportVehicles.every((vehicle) => vehicle.verification === "verified")).length;
  const activeDrivers = visibleDrivers.filter((driver) => driver.transportVehicles.some((vehicle) => vehicle.active)).length;
  const unavailableDrivers = visibleDrivers.filter((driver) => driver.availabilityStatus !== "available").length;

  return (
    <AdminShell title="Transport Drivers" active="/admin/transport/drivers">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-bold uppercase tracking-[0.14em] text-tn-blue">Transport management</p>
          <h2 className="text-2xl font-extrabold tracking-tight text-tn-blue-deep">Transport drivers</h2>
          <p className="mt-1 text-sm text-tn-muted">Manage drivers, vehicles, wallets and availability.</p>
        </div>
        <button type="button" className="tn-btn tn-btn-primary shadow-[0_10px_24px_rgba(5,84,251,0.22)]" onClick={() => setOpen(true)}>+ Add Transport Driver</button>
      </div>

      {error && <p role="alert" className="mb-4 text-sm text-red-700">{error}</p>}
      {toast && <div role="status" className="fixed right-5 top-5 z-[70] rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 shadow-lg">{toast}</div>}
      {!config && !error && <p role="status">Loading transport driversâ€¦</p>}
      {config && (
        <>
        <section className="relative mb-4 min-h-[132px] overflow-hidden rounded-[22px] border border-blue-100 bg-gradient-to-r from-blue-50 via-white to-cyan-50 px-5 py-5 shadow-[0_14px_40px_rgba(13,38,96,0.07)] sm:px-7"><div className="relative z-10 max-w-lg"><div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-tn-blue"><span className="grid h-8 w-8 place-items-center rounded-xl bg-tn-blue text-white"><Users size={17} /></span> Transport management</div><h3 className="mt-2 text-xl font-extrabold text-tn-blue-deep sm:text-2xl">Transport Drivers</h3><p className="mt-1 text-xs text-tn-muted">Manage drivers, vehicles, wallets and availability for transport services.</p></div><img src="/transport/city-road-skyline-transparent.png" alt="" aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 h-full w-2/3 object-cover object-bottom opacity-45" /><img src={selectedVehicle ? vehicleImage({ vehicleType: selectedVehicle }) : "/categories/transport-lineup.png"} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-5 z-10 h-28 w-40 object-contain sm:right-12 sm:h-32 sm:w-48" /></section>
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6"><SummaryCard icon={Users} label="Total Drivers" value={visibleDrivers.length} tone="bg-blue-50 text-blue-600" /><SummaryCard icon={CarFront} label="Total Vehicles" value={visibleVehicles} tone="bg-blue-50 text-blue-600" /><SummaryCard icon={ShieldCheck} label="Verified Drivers" value={verifiedDrivers} tone="bg-emerald-50 text-emerald-600" /><SummaryCard icon={WalletCards} label="Available Wallet" value={`₹${totalWallet.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`} tone="bg-amber-50 text-amber-600" /><SummaryCard icon={Activity} label="Active Drivers" value={activeDrivers} tone="bg-blue-50 text-blue-600" /><SummaryCard icon={MapPin} label="Unavailable" value={unavailableDrivers} tone="bg-violet-50 text-violet-600" /></div>
        <section className="overflow-hidden rounded-[22px] border border-tn-border bg-white shadow-[0_14px_40px_rgba(13,38,96,0.07)]">
          <div className="grid gap-3 border-b border-tn-border bg-gradient-to-r from-blue-50/80 to-slate-50 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:p-5">
            <label className="grid gap-1.5 text-xs font-bold uppercase tracking-wide text-tn-muted">Filter by city<select className="w-full rounded-xl border border-tn-border bg-white px-3 py-2.5 text-sm font-medium normal-case text-tn-blue-deep outline-none focus:border-tn-blue" value={filters.city} onChange={(event) => setFilters((current) => ({ ...current, city: event.target.value }))}><option value="">All cities</option>{(config.cities || []).map((city) => <option key={city.key} value={city.name}>{city.name}</option>)}</select></label>
            <label className="grid gap-1.5 text-xs font-bold uppercase tracking-wide text-tn-muted">Filter by vehicle type<select className="w-full rounded-xl border border-tn-border bg-white px-3 py-2.5 text-sm font-medium normal-case text-tn-blue-deep outline-none focus:border-tn-blue" value={filters.vehicleTypeId} onChange={(event) => setFilters((current) => ({ ...current, vehicleTypeId: event.target.value }))}><option value="">All vehicle types</option>{(config.vehicleTypes || []).map((type) => <option key={type.id} value={type.id}>{transportVehicleLabel(type.subcategory?.label || config.categories?.find((category) => category.id === type.subcategoryId)?.label || type.name || "Vehicle")}</option>)}</select></label>
            <div className="flex gap-2 text-xs font-semibold text-tn-muted"><span className="rounded-xl bg-white px-3 py-2.5 ring-1 ring-tn-border"><strong className="text-tn-blue-deep">{visibleDrivers.length}</strong> drivers</span><span className="rounded-xl bg-white px-3 py-2.5 ring-1 ring-tn-border"><strong className="text-tn-blue-deep">{visibleVehicles}</strong> vehicles</span></div>
          </div>
          <div className="grid gap-3 border-b border-tn-border p-3 sm:grid-cols-[1fr_180px_auto] sm:items-center"><label className="relative block"><span className="sr-only">Search drivers</span><input className="w-full rounded-xl border border-tn-border bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-tn-blue" placeholder="Search by driver, mobile or vehicle..." value={filters.search} onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} /></label><select className="rounded-xl border border-tn-border bg-slate-50 px-3 py-2.5 text-sm font-medium text-tn-blue-deep" value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))}><option value="">All status</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="available">Available</option><option value="unavailable">Unavailable</option><option value="verified">Verified</option><option value="unverified">Unverified</option></select><button type="button" className="rounded-xl border border-tn-border px-3 py-2.5 text-sm font-bold text-tn-blue-deep hover:bg-slate-50" onClick={() => setFilters({ city: "", vehicleTypeId: "", status: "", search: "" })}>Reset filters</button></div>
          <div className="grid gap-3 p-3 md:hidden">
            {visibleDrivers.flatMap((driver) => driver.transportVehicles.map((vehicle) => <article key={`mobile-${vehicle.id}`} className="rounded-2xl border border-tn-border bg-white p-4 shadow-sm"><div className="flex items-start justify-between gap-3"><div><h3 className="font-bold text-tn-blue-deep">{driver.name}</h3><p className="mt-1 text-xs text-tn-muted">{driver.mobileNumber || "—"} · {driver.city || "—"}</p></div><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${vehicle.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{vehicle.active ? "Active" : "Inactive"}</span></div><div className="mt-4 grid grid-cols-2 gap-3 text-sm"><div><span className="block text-xs text-tn-muted">Vehicle</span><strong>{vehicleLabel(vehicle)}</strong></div><div><span className="block text-xs text-tn-muted">Registration</span><strong>{vehicle.registrationNumber || "—"}</strong></div><div><span className="block text-xs text-tn-muted">Wallet</span><strong>{walletLabel(driver.transportWallet)}</strong></div><div><span className="block text-xs text-tn-muted">Verification</span><strong>{driver.transportVerification === "verified" && vehicle.verification === "verified" ? "Verified" : "Pending"}</strong></div></div><div className="mt-4 flex gap-2 border-t border-tn-border pt-3"><button type="button" className="flex-1 rounded-lg bg-tn-blue-tint px-3 py-2 text-sm font-bold text-tn-blue-deep" onClick={() => setViewing({ driver, vehicle })}>View</button><button type="button" className="flex-1 rounded-lg border border-tn-border px-3 py-2 text-sm font-bold text-tn-blue-deep" onClick={() => setSelected({ driver, vehicle })}>Edit</button><button type="button" className="rounded-lg px-3 py-2 text-sm font-bold text-red-700" onClick={() => deleteVehicle(driver, vehicle)}>Delete</button></div></article>))}
            {visibleDrivers.length === 0 && <p className="p-6 text-center text-sm text-tn-muted">No drivers match the selected filters.</p>}
          </div>
          <div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-tn-muted"><tr>
              {['Driver', 'Mobile', 'City', 'Vehicle', 'Registration', 'Wallet', 'Verification', 'Availability', 'Actions'].map((heading) => <th key={heading} className="px-3 py-3 font-semibold">{heading}</th>)}
            </tr></thead>
            <tbody>
              {visibleDrivers.map((driver) => (driver.transportVehicles || []).map((vehicle) => (
                <tr key={vehicle.id} className="border-t border-tn-border transition-colors hover:bg-blue-50/35">
                  <td className="px-4 py-4 font-bold text-tn-blue-deep">{driver.name}</td>
                  <td className="px-3 py-3">{driver.mobileNumber || "â€”"}</td>
                  <td className="px-3 py-3">{driver.city || "â€”"}</td>
                  <td className="px-3 py-3">{vehicleLabel(vehicle)}</td>
                  <td className="px-3 py-3">{vehicle.registrationNumber || "â€”"}</td>
                  <td className="px-4 py-4 whitespace-nowrap"><span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200">{walletLabel(driver.transportWallet)}</span></td>
                  <td className="px-4 py-4"><div className="flex flex-wrap gap-1.5"><span className={`rounded-full px-2 py-1 text-[11px] font-bold ${driver.transportVerification === "verified" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{driver.transportVerification === "verified" ? "Driver verified" : "Driver pending"}</span><span className={`rounded-full px-2 py-1 text-[11px] font-bold ${vehicle.verification === "verified" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{vehicle.verification === "verified" ? "Vehicle verified" : "Vehicle pending"}</span></div></td>
                  <td className="px-4 py-4"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${vehicle.active && driver.availabilityStatus === "available" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}><span className={`h-1.5 w-1.5 rounded-full ${vehicle.active && driver.availabilityStatus === "available" ? "bg-emerald-500" : "bg-slate-400"}`} />{vehicle.active && driver.availabilityStatus === "available" ? "Available" : driver.availabilityStatus || "Unavailable"}</span></td>
                  <td className="px-4 py-4"><div className="flex items-center gap-1.5"><button type="button" aria-label={`View ${driver.name}`} title="View driver" className="grid h-8 w-8 place-items-center rounded-lg bg-tn-blue-tint text-tn-blue-deep hover:bg-blue-100" onClick={() => setViewing({ driver, vehicle })}><Eye size={15} /></button><button type="button" aria-label={`Edit ${driver.name}`} title="Edit driver" className="grid h-8 w-8 place-items-center rounded-lg border border-tn-border text-tn-blue-deep hover:bg-slate-50" onClick={() => setSelected({ driver, vehicle })}><Pencil size={14} /></button><button type="button" aria-label={`Delete ${driver.name}`} title="Delete driver" className="grid h-8 w-8 place-items-center rounded-lg text-red-700 hover:bg-red-50" onClick={() => deleteVehicle(driver, vehicle)}><Trash2 size={14} /></button></div></td>
                </tr>
              ))) }
              {visibleDrivers.length === 0 && <tr><td colSpan="9" className="px-3 py-8 text-center text-tn-muted">No drivers match the selected filters.</td></tr>}
            </tbody>
          </table></div>
        </section>
        </>
      )}

      {open && config && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4" role="dialog" aria-modal="true" aria-label="Add transport driver">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto">
            <div className="mb-2 flex justify-end"><button type="button" className="rounded-full bg-white px-3 py-1 text-sm font-semibold" onClick={() => setOpen(false)}>Close</button></div>
            <AddTransportDriver config={config} save={save} onCreated={() => { setOpen(false); setToast("Driver added successfully."); window.setTimeout(() => setToast(""), 3500); }} />
          </div>
        </div>
      )}
      {selected && config && <DriverModal driver={selected.driver} vehicle={selected.vehicle} config={config} onClose={() => setSelected(null)} onSaved={async () => { setSelected(null); await refresh(); }} />}
      {viewing && <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4" role="dialog" aria-modal="true" aria-label="Transport driver details"><div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6"><div className="flex items-center justify-between"><h2 className="text-lg font-bold text-tn-blue-deep">Transport Driver Details</h2><button type="button" className="rounded-full border px-3 py-1 text-sm" onClick={() => setViewing(null)}>Close</button></div><dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2"><div><dt className="font-semibold">Driver</dt><dd>{viewing.driver.name}</dd></div><div><dt className="font-semibold">Mobile</dt><dd>{viewing.driver.mobileNumber || "â€”"}</dd></div><div><dt className="font-semibold">City</dt><dd>{viewing.driver.city || "â€”"}</dd></div><div><dt className="font-semibold">Vehicle</dt><dd>{vehicleLabel(viewing.vehicle)}</dd></div><div><dt className="font-semibold">Registration</dt><dd>{viewing.vehicle.registrationNumber}</dd></div><div><dt className="font-semibold">Status</dt><dd>Driver {viewing.driver.transportVerification}; Vehicle {viewing.vehicle.verification}; {viewing.vehicle.active ? "Active" : "Inactive"}</dd></div></dl><DriverBookings driverId={viewing.driver.id} /></div></div>}
    </AdminShell>
  );
}


