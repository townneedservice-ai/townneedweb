"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { adminTransportPath, fareAmount, mapPinUrl, statusLabels, transportBookingReference, transportRequest, transportVehicleLabel, tripAddress, whatsappLink } from "@/lib/transport";

const input = "w-full min-w-0 rounded-xl border border-tn-border bg-white px-3 py-2";
const card = "min-w-0 rounded-2xl border border-tn-border bg-white p-4";
const actionButton = "tn-btn tn-btn-primary";
const statusDate = (value) => new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });

export function TransportDispatchList() {
  const [filters, setFilters] = useState({});
  const [page, setPage] = useState(1);
  const [list, setList] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [configuration, setConfiguration] = useState(null);
  const [vendors, setVendors] = useState([]);
  const [vehicleTab, setVehicleTab] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      transportRequest(adminTransportPath + "/configuration", { signal: controller.signal }),
      transportRequest(adminTransportPath + "/vendors", { signal: controller.signal }),
    ]).then(([config, vendorList]) => {
      if (controller.signal.aborted) return;
      setConfiguration(config.data);
      setVendors(vendorList.data);
    }).catch((failure) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      const params = new URLSearchParams({ ...filters, page });
      try {
        const [bookings, stats] = await Promise.all([
          transportRequest(adminTransportPath + "/bookings?" + params, { signal: controller.signal }),
          transportRequest(adminTransportPath + "/dashboard", { signal: controller.signal }),
        ]);
        if (controller.signal.aborted) return;
        setList(bookings.data);
        setDashboard(stats.data);
        setError("");
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure.message);
      }
    }
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [filters, page]);

  function selectVehicleTab(value) {
    setVehicleTab(value);
    setPage(1);
    setFilters((current) => {
      const next = { ...current };
      if (value) next.vehicleTypeId = value;
      else delete next.vehicleTypeId;
      return next;
    });
  }

  const vehicleTabs = configuration?.vehicleTypes?.map((type) => ({
    id: String(type.id),
    label: transportVehicleLabel(configuration.categories.find((category) => category.id === type.subcategoryId)?.label || "Vehicle"),
  })) || [];

  function BookingTable() {
    if (!list) return null;
    return <div className="overflow-x-auto rounded-2xl border border-tn-border bg-white"><table className="w-full min-w-[1180px] text-left text-[13px]"><thead className="bg-slate-50"><tr>{["Booking ID", "Service", "Category", "Customer", "Location", "Date & Time", "Service Details", "Vendor", "Status", "Actions"].map((heading) => <th key={heading} className="border-b border-tn-border px-3 py-3 font-semibold text-tn-muted">{heading}</th>)}</tr></thead><tbody>{list.bookings.map((item) => <tr key={item.id} className="border-b border-tn-border last:border-0 align-top"><td className="px-3 py-3 font-mono text-tn-muted">{transportBookingReference(item.id)}</td><td className="px-3 py-3 font-semibold">Transport booking</td><td className="px-3 py-3">Transport</td><td className="px-3 py-3"><strong>{item.customerName}</strong><br /><span className="text-tn-muted">{item.customerMobile}</span></td><td className="max-w-[260px] px-3 py-3 break-words"><div><strong className="text-tn-blue-deep">Pickup:</strong> {item.trip.pickupLabel || tripAddress(item.trip.pickupAddress, item.trip.pickupLandmark, item.trip.pickup)}</div><div className="mt-2 border-t border-tn-border/70 pt-2"><strong className="text-tn-blue-deep">Drop:</strong> {item.trip.dropLabel || tripAddress(item.trip.dropAddress, item.trip.dropLandmark, item.trip.drop)}</div></td><td className="px-3 py-3 whitespace-nowrap">{statusDate(item.createdAt)}</td><td className="px-3 py-3">{item.trip.vehicleName}<br /><span className="text-tn-muted">{(item.trip.distanceMetres / 1000).toFixed(2)} km · {fareAmount(item.fare.totalMinor, item.fare.currency)}</span></td><td className="px-3 py-3">{item.status === "requested" ? "Pending assignment" : (item.assignments[0]?.vendorName || "Driver unavailable")}</td><td className="px-3 py-3"><span className="rounded-full border border-tn-border px-2 py-1 text-xs">{statusLabels[item.status]}</span><br /><span className="text-xs text-tn-muted">{item.cashCollectedAt ? "Cash Collected" : "Cash Pending"}</span></td><td className="px-3 py-3"><Link className="tn-btn tn-btn-primary whitespace-nowrap px-3 py-2 text-xs" href={"/admin/transport/bookings/" + item.id}>View Booking</Link></td></tr>)}</tbody></table></div>;
  }

  return (
    <AdminShell title="Transport Bookings" active="/admin/transport">
      <div className="grid gap-4">
        <div className="flex flex-wrap gap-3"><Link className="tn-btn tn-btn-outline" href="/admin/transport">Transport configuration</Link></div>
        {dashboard && (
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {[
              ["Total bookings", Object.values(dashboard.byStatus).reduce((sum, count) => sum + count, 0)],
              ["Today", dashboard.today], ["Pending assignment", dashboard.byStatus.requested ?? 0],
              ["Available vendors", dashboard.availableVendors], ["Active trips", dashboard.byStatus.picked_up ?? 0],
              ["Completed", dashboard.byStatus.completed ?? 0], ["Cancelled", dashboard.byStatus.cancelled ?? 0],
              ["Completed trip value", dashboard.completedValue.map((item) => fareAmount(Number(item.amountMinor), item.currency)).join(" · ") || "—"],
              ["Completed, cash pending", dashboard.cashPending], ["Cash collected", dashboard.cashCollected],
            ].map(([label, value]) => <div key={label} className={card}><dt className="text-sm">{label}</dt><dd className="text-xl font-bold">{value}</dd></div>)}
          </dl>
        )}
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Transport vehicle bookings">
          <button type="button" role="tab" aria-selected={!vehicleTab} onClick={() => selectVehicleTab("")} className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${!vehicleTab ? "border-tn-blue bg-tn-blue text-white" : "border-tn-border bg-white text-tn-blue-deep"}`}>All bookings</button>
          {vehicleTabs.map((tab) => <button type="button" role="tab" aria-selected={vehicleTab === tab.id} key={tab.id} onClick={() => selectVehicleTab(tab.id)} className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${vehicleTab === tab.id ? "border-tn-blue bg-tn-blue text-white" : "border-tn-border bg-white text-tn-blue-deep"}`}>{tab.label} bookings</button>)}
        </div>
        <form className={card} onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          setFilters({ ...Object.fromEntries(new FormData(event.currentTarget)), ...(vehicleTab ? { vehicleTypeId: vehicleTab } : {}) });
        }}>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm">Search<input className={input} name="q" placeholder="Booking ID, name or phone" /></label>
            <label className="text-sm">Status<select className={input} name="status">
              <option value="">Any status</option>
              {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            <label className="text-sm">City<select className={input} name="cityKey">
              <option value="">Any city</option>
              {configuration?.cities.map((city) => <option key={city.key} value={city.key}>{city.name}</option>)}
            </select></label>
            <label className="text-sm">Vehicle<select className={input} name="vehicleTypeId">
              <option value="">Any vehicle</option>
              {configuration?.vehicleTypes.map((type) => <option key={type.id} value={type.id}>{configuration.categories.find((category) => category.id === type.subcategoryId)?.label}</option>)}
            </select></label>
            <label className="text-sm">Vendor<select className={input} name="vendorId">
              <option value="">Any vendor</option>
              {vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}
            </select></label>
            <label className="text-sm">Payment<select className={input} name="payment"><option value="">Any payment status</option><option value="pending">Cash Pending</option><option value="collected">Cash Collected</option></select></label>
            <label className="text-sm">From date<input className={input} type="date" name="from" /></label>
            <label className="text-sm">To date<input className={input} type="date" name="to" /></label>
          </div>
          <button className="tn-btn tn-btn-outline mt-3" type="submit">Apply filters</button>
        </form>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {!list && !error && <p role="status">Loading transport bookings…</p>}
        {list && <><p className="text-sm">{list.total} transport bookings</p><BookingTable /><nav className="flex gap-3" aria-label="Booking pages"><button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page}</span><button type="button" disabled={page * 25 >= list.total} onClick={() => setPage(page + 1)}>Next</button></nav></>}
        {false && <div className="grid gap-2">
          <p className="text-sm">{list.total} bookings</p>
          {list.bookings.map((item) => (
            <article key={item.id} className={card}>
              <div className="flex flex-wrap justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-bold">{item.customerName} · {statusLabels[item.status]}</h2>
                  <p className="break-all text-sm">{transportBookingReference(item.id)} · {item.customerMobile}</p>
                  <p className="text-sm">{item.cityKey} · {item.trip.vehicleName} · {(item.trip.distanceMetres / 1000).toFixed(2)} km · Ride {fareAmount(item.fare.rideFareSubtotalMinor ?? item.fare.totalMinor, item.fare.currency)}{item.fare.platformFeeMinor ? ` · Fee ${fareAmount(item.fare.platformFeeMinor, item.fare.currency)}` : ""}{item.fare.taxMinor ? ` · ${item.fare.taxName || "Tax"} ${fareAmount(item.fare.taxMinor, item.fare.currency)}` : ""} · Total {fareAmount(item.fare.totalMinor, item.fare.currency)}</p>
                  <p className="text-sm">{item.trip.pickupLabel || tripAddress(item.trip.pickupAddress, item.trip.pickupLandmark, item.trip.pickup)} → {item.trip.dropLabel || tripAddress(item.trip.dropAddress, item.trip.dropLandmark, item.trip.drop)}</p>
                  <p className="text-sm">{item.status === "requested" ? "Awaiting driver assignment" : (item.assignments[0]?.vendorName || "Driver unavailable")} · {item.cashCollectedAt ? "Cash Collected" : "Cash Pending"} · {statusDate(item.createdAt)}</p>
                </div>
                <Link className="tn-btn tn-btn-outline self-start" href={"/admin/transport/bookings/" + item.id}>View Booking</Link>
              </div>
            </article>
          ))}
          <nav className="flex gap-3" aria-label="Booking pages">
            <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span>Page {page}</span>
            <button type="button" disabled={page * 25 >= list.total} onClick={() => setPage(page + 1)}>Next</button>
          </nav>
        </div>}
      </div>
    </AdminShell>
  );
}

export function TransportDispatchDetail({ id }) {
  const [booking, setBooking] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const path = adminTransportPath + "/bookings/" + encodeURIComponent(id);
  const current = booking?.assignments.find((item) => !item.releasedAt);
  const assignable = ["requested", "assigned", "confirmed"].includes(booking?.status);

  useEffect(() => {
    const controller = new AbortController();
    transportRequest(path, { signal: controller.signal }).then(async ({ data }) => {
      if (controller.signal.aborted) return;
      setBooking(data);
      if (!["requested", "assigned", "confirmed"].includes(data.status)) return;
      const result = await transportRequest(path + "/candidates", { signal: controller.signal });
      if (!controller.signal.aborted) setCandidates(result.data);
    }).catch((failure) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [path, reload]);

  async function act(action, values = {}) {
    setBusy(true);
    setError("");
    try {
      const { data } = await transportRequest(path + "/actions", { method: "POST", body: {
        action, version: booking.version, assignmentId: current?.id, ...values,
      } });
      setPreview(false);
      setBooking(data);
      setReload((n) => n + 1);
    } catch (failure) {
      setError(failure.message);
      if (failure.status === 409) { setPreview(false); setReload((n) => n + 1); }
    } finally {
      setBusy(false);
    }
  }

  function submit(event, action, data) {
    event.preventDefault();
    act(action, data(new FormData(event.currentTarget)));
  }

  const share = current ? whatsappLink(booking, { ...current, whatsapp: booking.shareWhatsApp }) : null;

  return (
    <AdminShell title="Transport Booking Details" active="/admin/transport">
      <div className="grid gap-4">
        <Link className="text-sm font-semibold text-tn-blue" href="/admin/transport/bookings">Back to transport bookings</Link>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {!booking && !error && <p role="status">Loading booking…</p>}
        {booking && <>
          <section className={card}>
            <h2 className="text-xl font-bold">{statusLabels[booking.status]}</h2>
            <p className="break-all text-sm">Booking ID {transportBookingReference(booking.id)}</p>
            <p>{booking.customerName} · {booking.customerMobile}</p>
            <p>{booking.trip.vehicleName} · {(booking.trip.distanceMetres / 1000).toFixed(2)} km · {Math.ceil(booking.trip.durationSeconds / 60)} min · Ride {fareAmount(booking.fare.rideFareSubtotalMinor ?? booking.fare.totalMinor, booking.fare.currency)}{booking.fare.platformFeeMinor ? ` · Fee ${fareAmount(booking.fare.platformFeeMinor, booking.fare.currency)}` : ""}{booking.fare.taxMinor ? ` · ${booking.fare.taxName || "Tax"} ${fareAmount(booking.fare.taxMinor, booking.fare.currency)}` : ""} · Total {fareAmount(booking.fare.totalMinor, booking.fare.currency)}</p>
            <p>{booking.cashCollectedAt ? "Cash Collected" : "Cash Pending"}</p>
            {["pickup", "drop"].map((kind) => <p key={kind} className="break-words">
              <a href={mapPinUrl(booking.trip[kind])} target="_blank" rel="noreferrer" className="text-tn-blue">
                {kind === "pickup" ? "Pickup" : "Drop"} {booking.trip[kind + "Label"] || tripAddress(booking.trip[kind + "Address"], booking.trip[kind + "Landmark"], booking.trip[kind])}
              </a>
            </p>)}
            {booking.trip.loading && <p>Loading · {booking.trip.loading.type} · {booking.trip.loading.weightKg} kg · {booking.trip.loading.helper ? "Helper required" : "No helper"} · {booking.trip.loading.description}</p>}
            {booking.trip.instructions && <p className="break-words">Instructions · {booking.trip.instructions}</p>}
            {current && <p>Assigned driver · {current.vendorName} · {current.registrationNumber} · {current.mobile || "Phone unavailable"}</p>}
          </section>

          <fieldset disabled={busy} className={card + " grid gap-4"}>
            <legend className="px-1 font-bold">Admin actions</legend>
            <p className="rounded-xl bg-slate-50 p-3 text-sm text-tn-muted">All verified and available drivers with a matching {booking.trip.vehicleName} vehicle in the correct city are shown.</p>
            {assignable && (
              <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => submit(event, current ? "reassign" : "assign", (form) => ({ vehicleId: Number(form.get("vehicleId")) }))}>
                <label className="grid gap-1 text-sm">Eligible driver and vehicle
                  <select className={input} name="vehicleId" required defaultValue="">
                    <option value="">Select driver and vehicle</option>
                    {candidates.filter((vehicle) => vehicle.id !== current?.vehicleId).map((vehicle) => (
                      <option value={vehicle.id} key={vehicle.id}>{vehicle.vendorName} · {vehicle.registrationNumber}</option>
                    ))}
                  </select>
                </label>
                {candidates.length === 0 && <p className="w-full text-sm text-tn-muted">No verified driver/vehicle is available for {booking.trip.vehicleName} in {booking.cityKey}.</p>}
                <button className={actionButton} type="submit">{current ? "Reassign Driver" : "Assign Driver"}</button>
              </form>
            )}
            {current && assignable && (
              <div className="grid gap-2">
                <button className="tn-btn tn-btn-outline w-fit" type="button" disabled={!share}
                  onClick={async () => {
                    if (preview) { setPreview(false); return; }
                    setError("");
                    try {
                      const { data } = await transportRequest(path);
                      setBooking(data);
                      if (data.version === booking.version) setPreview(true);
                      else {
                        setError("Booking changed. Review the current driver before sharing.");
                        setReload((value) => value + 1);
                      }
                    } catch (failure) { setError(failure.message); }
                  }} aria-expanded={preview}>Share on WhatsApp</button>
                {!share && <p className="text-sm">Add a valid WhatsApp number to the vendor record or confirm by phone.</p>}
                {preview && share && (
                  <div className="grid gap-2 rounded-xl border border-tn-border p-3">
                    <p className="font-semibold">Review message for {current.vendorName} · {booking.shareWhatsApp}</p>
                    <pre className="whitespace-pre-wrap break-words text-sm">{share.message}</pre>
                    <a className="tn-btn tn-btn-primary w-fit" href={share.url} target="_blank" rel="noopener noreferrer">Open WhatsApp</a>
                  </div>
                )}
              </div>
            )}
            {current && booking.status === "assigned" && (
              <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => submit(event, "confirm", (form) => ({ channel: form.get("channel") }))}>
                <label className="grid gap-1 text-sm">Driver confirmed via
                  <select className={input} name="channel" required defaultValue="">
                    <option value="">Select channel</option><option value="whatsapp">WhatsApp</option><option value="phone">Phone call</option>
                  </select>
                </label>
                <button className={actionButton} type="submit">Confirm Driver Acceptance</button>
              </form>
            )}
            {current && assignable && (
              <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => submit(event, "decline", (form) => ({ reason: form.get("reason") }))}>
                <label className="grid gap-1 text-sm">Decline or unavailable reason<input className={input} name="reason" required maxLength={300} /></label>
                <button className="tn-btn tn-btn-outline" type="submit">Mark Driver Declined</button>
              </form>
            )}
            {booking.status === "confirmed" && <button className={actionButton + " w-fit"} type="button" onClick={() => act("pickup")}>Mark Picked Up</button>}
            {booking.status === "picked_up" && <button className={actionButton + " w-fit"} type="button" onClick={() => act("complete")}>Mark Completed</button>}
            {booking.status === "completed" && !booking.cashCollectedAt && <button className={actionButton + " w-fit"} type="button" onClick={() => act("cash")}>Confirm Cash Collected</button>}
            {!["completed", "cancelled"].includes(booking.status) && (
              <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => submit(event, "cancel", (form) => ({ reason: form.get("reason") }))}>
                <label className="grid gap-1 text-sm">Admin cancellation reason<input className={input} name="reason" required maxLength={300} /></label>
                <button className="tn-btn tn-btn-outline" type="submit">Cancel Booking</button>
              </form>
            )}
          </fieldset>

          <section className={card}>
            <h2 className="mb-2 font-bold">Status history</h2>
            <ol className="grid gap-2 text-sm">{booking.history.map((item) =>
              <li key={item.id} className="break-words">{item.event === "cash" ? "Cash Collected" : `${item.event} · ${statusLabels[item.toStatus]}`} · {item.actor} · {statusDate(item.createdAt)}{item.reason && ` · ${item.reason}`}</li>
            )}</ol>
          </section>
          <section className={card}>
            <h2 className="mb-2 font-bold">Assignment history</h2>
            {booking.assignments.length === 0 && <p>No driver has been assigned.</p>}
            <ol className="grid gap-2 text-sm">{booking.assignments.map((item) =>
              <li key={item.id}>{item.vendorName} · {item.registrationNumber} · Assigned by {item.createdBy} at {statusDate(item.createdAt)}
                {item.confirmedAt && ` · Confirmed via ${item.channel} at ${statusDate(item.confirmedAt)}`}
                {item.releasedAt && ` · Released at ${statusDate(item.releasedAt)} · ${item.releaseReason}`}
              </li>
            )}</ol>
          </section>
        </>}
      </div>
    </AdminShell>
  );
}
