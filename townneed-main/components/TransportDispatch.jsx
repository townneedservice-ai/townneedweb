"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { adminTransportPath, fareAmount, statusLabels, transportBookingReference, transportRequest, transportVehicleLabel, tripAddress } from "@/lib/transport";

const input = "w-full min-w-0 rounded-xl border border-tn-border bg-white px-3 py-2";
const card = "min-w-0 rounded-2xl border border-tn-border bg-white p-4";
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
