"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { apiJson } from "@/lib/api";

const base = "/api/v1/admin/transport";
const control = "w-full rounded-xl border border-tn-border bg-white px-3 py-2.5";
const card = "rounded-2xl border border-tn-border bg-white p-5";

function Field({ label, name, value, options, type = "text", required = false }) {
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
        <input name={name} type={type} required={required} defaultValue={value ?? ""}
          min={type === "number" ? 0 : undefined} className={control} />
      )}
    </label>
  );
}

function Check({ name, children, checked }) {
  return <label className="flex items-center gap-2 text-sm"><input name={name} type="checkbox" defaultChecked={checked} />{children}</label>;
}

function ConfigForm({ title, onSave, children }) {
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
        <button type="submit" className="tn-btn tn-btn-primary w-fit">{saving ? "Saving…" : "Save"}</button>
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
    await apiJson(`${base}${path}`, {
      method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
    });
    await refresh();
  }

  const categories = config?.categories ?? [];
  const vehicleTypes = config?.vehicleTypes ?? [];
  const cityOptions = config?.cities.map((city) => [city.key, city.name]) ?? [];
  const labelFor = (id) => categories.find((category) => category.id === id)?.label || "Vehicle";
  const vehicleOptions = vehicleTypes.map((type) => [type.id, labelFor(type.subcategoryId)]);
  const area = config?.serviceAreas.find((item) => item.cityKey === cityKey);
  const type = vehicleTypes.find((item) => String(item.subcategoryId) === subcategoryId);
  const option = area?.options.find((item) => item.vehicleTypeId === type?.id);
  const fare = option?.fareRule;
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
          {cityKey && <ConfigForm key={cityKey} title="Service area" onSave={(form) => save(cityPath, {
            boundary: readJson(form, "boundary"), active: form.has("active"),
          })}>
            <Field name="boundary" label="GeoJSON polygon (longitude, latitude)" type="textarea" required
              value={area && JSON.stringify(area.boundary, null, 2)} />
            <Check name="active" checked={area?.active}>Enable service area</Check>
          </ConfigForm>}
          {subcategoryId && <ConfigForm key={subcategoryId} title="Vehicle type" onSave={(form) => save(
            `/vehicle-types/${subcategoryId}`, {
              description: form.get("description"), image: form.get("image"),
              passengerCapacity: numberOrNull(form, "passengers"), loadingCapacityKg: numberOrNull(form, "loading"),
              requiresGoods: form.has("goods"), active: form.has("active"),
            },
          )}>
            <Field name="description" label="Description" value={type?.description} />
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
          {option && <ConfigForm key={`${vehiclePath}/fare`} title="Fare settings" onSave={(form) => save(`${vehiclePath}/fare`, {
            startingMinor: Number(form.get("start")), perKmMinor: Number(form.get("perKm")),
            minimumMinor: Number(form.get("minimum")), helperMinor: Number(form.get("helper")),
            otherCharges: readJson(form, "extras", []), currency: form.get("currency"), active: form.has("active"),
          })}>
            <Field name="start" label="Starting fare (paise)" type="number" value={fare?.startingMinor} required />
            <Field name="perKm" label="Per-km fare (paise)" type="number" value={fare?.perKmMinor} required />
            <Field name="minimum" label="Minimum fare (paise)" type="number" value={fare?.minimumMinor} required />
            <Field name="helper" label="Helper charge (paise)" type="number" value={fare?.helperMinor ?? 0} required />
            <Field name="extras" label="Additional charges JSON (label, amountMinor)" type="textarea"
              value={fare && JSON.stringify(fare.otherCharges, null, 2)} />
            <Field name="currency" label="Currency code" value={fare?.currency ?? "INR"} required />
            <Check name="active" checked={fare?.active}>Enable fare rule</Check>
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
