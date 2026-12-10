"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { AddTransportDriver } from "@/components/AdminTransportClient";
import { apiJson } from "@/lib/api";
import { transportVehicleLabel } from "@/lib/transport";

const base = "/api/v1/admin/transport";

function vehicleLabel(vehicle) {
  return transportVehicleLabel(vehicle?.vehicleType?.subcategory?.label || vehicle?.vehicleType?.name || "Transport vehicle");
}

function DriverModal({ driver, vehicle, config, onClose, onSaved }) {
  const [form, setForm] = useState({ name: driver?.name || "", mobileNumber: driver?.mobileNumber || "", whatsappNumber: driver?.whatsappNumber || driver?.mobileNumber || "", city: driver?.city || "", vehicleTypeId: String(vehicle?.vehicleTypeId || ""), registrationNumber: vehicle?.registrationNumber || "", passengerCapacity: vehicle?.passengerCapacity ?? "", loadingCapacityKg: vehicle?.loadingCapacityKg ?? "", availabilityStatus: driver?.availabilityStatus || "available" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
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
      await onSaved();
    } catch (failure) { setError(failure.message); } finally { setSaving(false); }
  }
  return <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4" role="dialog" aria-modal="true" aria-label="Edit transport driver"><form onSubmit={submit} className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-tn-border bg-white p-6"><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold text-tn-blue-deep">Edit Transport Driver</h2><button type="button" className="rounded-full border px-3 py-1 text-sm" onClick={onClose}>Close</button></div><div className="grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm font-medium">Driver/vendor name<input className="w-full rounded-xl border border-tn-border px-3 py-2.5" required value={form.name} onChange={(event) => update("name", event.target.value)} /></label><label className="grid gap-1 text-sm font-medium">Mobile number<input className="w-full rounded-xl border border-tn-border px-3 py-2.5" required value={form.mobileNumber} onChange={(event) => update("mobileNumber", event.target.value)} /></label><label className="grid gap-1 text-sm font-medium">WhatsApp number<input className="w-full rounded-xl border border-tn-border px-3 py-2.5" value={form.whatsappNumber} onChange={(event) => update("whatsappNumber", event.target.value)} /></label><label className="grid gap-1 text-sm font-medium">Service city<select className="w-full rounded-xl border border-tn-border px-3 py-2.5" required value={form.city} onChange={(event) => update("city", event.target.value)}>{(config.cities || []).map((city) => <option key={city.key} value={city.name}>{city.name}</option>)}</select></label><label className="grid gap-1 text-sm font-medium">Vehicle type<select className="w-full rounded-xl border border-tn-border px-3 py-2.5" required value={form.vehicleTypeId} onChange={(event) => update("vehicleTypeId", event.target.value)}>{vehicleOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label><label className="grid gap-1 text-sm font-medium">Registration number<input className="w-full rounded-xl border border-tn-border px-3 py-2.5" required value={form.registrationNumber} onChange={(event) => update("registrationNumber", event.target.value)} /></label><label className="grid gap-1 text-sm font-medium">Passenger capacity<input className="w-full rounded-xl border border-tn-border px-3 py-2.5" type="number" min="1" value={form.passengerCapacity} onChange={(event) => update("passengerCapacity", event.target.value)} /></label><label className="grid gap-1 text-sm font-medium">Loading capacity (kg)<input className="w-full rounded-xl border border-tn-border px-3 py-2.5" type="number" min="1" value={form.loadingCapacityKg} onChange={(event) => update("loadingCapacityKg", event.target.value)} /></label><label className="grid gap-1 text-sm font-medium">Availability<select className="w-full rounded-xl border border-tn-border px-3 py-2.5" value={form.availabilityStatus} onChange={(event) => update("availabilityStatus", event.target.value)}><option value="available">Available</option><option value="unavailable">Unavailable</option></select></label></div><button disabled={saving} className="tn-btn tn-btn-primary mt-5" type="submit">{saving ? "Saving…" : "Save Changes"}</button>{error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}</form></div>;
}

export function AdminTransportDriversClient() {
  const [config, setConfig] = useState(null);
  const [drivers, setDrivers] = useState([]);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [viewing, setViewing] = useState(null);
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

  return (
    <AdminShell title="Transport Drivers" active="/admin/transport/drivers">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-tn-blue-deep">Transport driver history</h2>
          <p className="mt-1 text-sm text-tn-muted">All transport drivers and their registered vehicles are listed here.</p>
        </div>
        <button type="button" className="tn-btn tn-btn-primary" onClick={() => setOpen(true)}>Add Transport Driver</button>
      </div>

      {error && <p role="alert" className="mb-4 text-sm text-red-700">{error}</p>}
      {toast && <div role="status" className="fixed right-5 top-5 z-[70] rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 shadow-lg">{toast}</div>}
      {!config && !error && <p role="status">Loading transport drivers…</p>}
      {config && (
        <section className="overflow-x-auto rounded-2xl border border-tn-border bg-white p-4">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead className="bg-slate-50 text-tn-muted"><tr>
              {['Driver', 'Mobile', 'City', 'Vehicle', 'Registration', 'Verification', 'Availability', 'Actions'].map((heading) => <th key={heading} className="px-3 py-3 font-semibold">{heading}</th>)}
            </tr></thead>
            <tbody>
              {drivers.map((driver) => (driver.transportVehicles || []).map((vehicle) => (
                <tr key={vehicle.id} className="border-t border-tn-border">
                  <td className="px-3 py-3 font-semibold">{driver.name}</td>
                  <td className="px-3 py-3">{driver.mobileNumber || "—"}</td>
                  <td className="px-3 py-3">{driver.city || "—"}</td>
                  <td className="px-3 py-3">{vehicleLabel(vehicle)}</td>
                  <td className="px-3 py-3">{vehicle.registrationNumber || "—"}</td>
                  <td className="px-3 py-3">Driver: {driver.transportVerification || "Pending"}<br />Vehicle: {vehicle.verification || "Pending"}</td>
                  <td className="px-3 py-3">{driver.availabilityStatus || "—"}{vehicle.active ? " · Active" : " · Inactive"}</td>
                  <td className="px-3 py-3"><div className="flex flex-wrap gap-2"><button type="button" className="font-semibold text-tn-blue" onClick={() => setViewing({ driver, vehicle })}>View</button><button type="button" className="font-semibold text-tn-blue" onClick={() => setSelected({ driver, vehicle })}>Edit</button><button type="button" className="font-semibold text-red-700" onClick={() => deleteVehicle(driver, vehicle)}>Delete</button></div></td>
                </tr>
              ))) }
              {drivers.length === 0 && <tr><td colSpan="8" className="px-3 py-8 text-center text-tn-muted">No transport drivers created yet.</td></tr>}
            </tbody>
          </table>
        </section>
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
      {viewing && <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4" role="dialog" aria-modal="true" aria-label="Transport driver details"><div className="w-full max-w-lg rounded-2xl bg-white p-6"><div className="flex items-center justify-between"><h2 className="text-lg font-bold text-tn-blue-deep">Transport Driver Details</h2><button type="button" className="rounded-full border px-3 py-1 text-sm" onClick={() => setViewing(null)}>Close</button></div><dl className="mt-4 grid gap-2 text-sm"><div><dt className="font-semibold">Driver</dt><dd>{viewing.driver.name}</dd></div><div><dt className="font-semibold">Mobile</dt><dd>{viewing.driver.mobileNumber || "—"}</dd></div><div><dt className="font-semibold">City</dt><dd>{viewing.driver.city || "—"}</dd></div><div><dt className="font-semibold">Vehicle</dt><dd>{vehicleLabel(viewing.vehicle)}</dd></div><div><dt className="font-semibold">Registration</dt><dd>{viewing.vehicle.registrationNumber}</dd></div><div><dt className="font-semibold">Status</dt><dd>Driver {viewing.driver.transportVerification}; Vehicle {viewing.vehicle.verification}; {viewing.vehicle.active ? "Active" : "Inactive"}</dd></div></dl></div></div>}
    </AdminShell>
  );
}
