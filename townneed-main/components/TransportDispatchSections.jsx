"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Banknote, Car, Clock, MapPin, Route, Wallet } from "lucide-react";
import GoogleTransportMap from "./GoogleTransportMap";
import { date, input, panel, primary, secondary, Skeleton } from "./TransportWalletViews";
import { fareAmount, mapPinUrl, statusLabels, transportBookingReference, tripAddress, whatsappMessageLink } from "@/lib/transport";

export const walletPath = "/admin/transport/wallet";
const milestones = ["requested", "assigned", "confirmed", "picked_up", "completed"];
export const eventLabels = { assign: "Driver Assigned", reassign: "Driver Reassigned", decline: "Driver Declined", cash: "Cash Collected", complete: "Ride Completed" };

export function Section({ title, children }) {
  return <section className={panel + " grid gap-3 p-4 sm:p-5"}><h2 className="font-bold text-tn-blue-deep">{title}</h2>{children}</section>;
}

export function Badge({ children, tone = "blue" }) {
  const tones = { blue: "bg-blue-50 text-blue-900", green: "bg-emerald-50 text-emerald-900", amber: "bg-amber-50 text-amber-900", red: "bg-red-50 text-red-900" };
  return <span className={"w-fit rounded-full px-2.5 py-1 text-xs font-semibold " + tones[tone]}>{children}</span>;
}

export function PaymentBadge({ booking }) {
  return <Badge tone={booking.cashCollectedAt ? "green" : "amber"}>{booking.cashCollectedAt ? "Cash Collected" : "Cash Pending"}</Badge>;
}

export function Summary({ booking }) {
  const { trip, fare } = booking;
  const entries = [[Banknote, "Total booking fare", fareAmount(fare.totalMinor, fare.currency)], [Route, "Road distance", (trip.distanceMetres / 1000).toFixed(2) + " km"],
    [Clock, "Estimated duration", Math.ceil(trip.durationSeconds / 60) + " min"], [Wallet, "Platform fee", fareAmount(fare.platformFeeMinor ?? 0, fare.currency)],
    [Banknote, "Payment status", <PaymentBadge key="status" booking={booking} />]];
  return <dl className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-5">{entries.map(([Icon, label, value]) =>
    <div className={panel + " p-3 sm:p-4"} key={label}><Icon size={17} className="mb-2 text-blue-700" aria-hidden="true" />
      <dt className="text-xs text-slate-600">{label}</dt><dd className="mt-1 break-words font-bold tabular-nums text-tn-blue-deep">{value}</dd>
    </div>)}</dl>;
}

export function Customer({ booking }) {
  const share = whatsappMessageLink(booking.customerMobile, "TownNeed transport booking " + transportBookingReference(booking.id) + ". Please confirm your pickup details.");
  return <Section title="Customer details">
    <div><p className="font-semibold">{booking.customerName || "Customer"}</p><p className="text-sm text-slate-600">{booking.customerMobile || "Phone unavailable"}</p></div>
    <div className="flex flex-wrap gap-2">
      {booking.customerMobile && <a className={secondary} href={"tel:" + booking.customerMobile}>Call Customer</a>}
      {share && <a className={secondary} href={share.url} target="_blank" rel="noopener noreferrer">WhatsApp Customer</a>}
    </div>
  </Section>;
}

export function Ride({ booking }) {
  const { trip, vehicle } = booking;
  const [showMap, setShowMap] = useState(false);
  const bounds = useMemo(() => {
    if (trip.pickup?.length !== 2 || trip.drop?.length !== 2) return null;
    const [a, b] = [trip.pickup, trip.drop];
    return { north: Math.max(a[1], b[1]) + 0.001, south: Math.min(a[1], b[1]) - 0.001,
      east: Math.max(a[0], b[0]) + 0.001, west: Math.min(a[0], b[0]) - 0.001 };
  }, [trip.pickup, trip.drop]);
  const directions = bounds ? "https://www.google.com/maps/dir/?" + new URLSearchParams({
    api: "1", origin: trip.pickup.slice().reverse().join(","), destination: trip.drop.slice().reverse().join(","), travelmode: "driving",
  }) : null;
  const image = vehicle?.image || vehicle?.subcategory?.image;
  const capacity = trip.loading ? vehicle?.loadingCapacityKg && "Capacity " + vehicle.loadingCapacityKg + " kg" :
    vehicle?.passengerCapacity && "Capacity " + vehicle.passengerCapacity + " passengers";
  return <Section title="Ride and route">
    <div className="flex items-center gap-3">
      {image ? <img src={image} alt="" className="size-12 rounded-xl object-cover" /> : <span className="grid size-12 place-items-center rounded-xl bg-blue-50 text-blue-700"><Car size={23} aria-hidden="true" /></span>}
      <div><p className="font-semibold">{trip.vehicleName}</p><p className="text-sm text-slate-600">{[(trip.distanceMetres / 1000).toFixed(2) + " km", Math.ceil(trip.durationSeconds / 60) + " min", capacity].filter(Boolean).join(" · ")}</p></div>
    </div>
    <div className="grid gap-3 rounded-xl bg-slate-50 p-3">
      {["pickup", "drop"].map((kind) => {
        const point = trip[kind], label = trip[kind + "Label"], address = trip[kind + "Address"], landmark = trip[kind + "Landmark"];
        return <div className="flex items-start gap-2" key={kind}>
          <MapPin aria-hidden="true" size={17} className={kind === "pickup" ? "shrink-0 text-emerald-700" : "shrink-0 text-red-700"} />
          <div className="min-w-0 break-words text-sm">
            <p className="text-xs text-slate-600">{kind === "pickup" ? "Pickup" : "Drop"}</p>
            {point?.length === 2 ? <a className="font-semibold text-blue-800" href={mapPinUrl(point)} target="_blank" rel="noreferrer">{label || tripAddress(address, "", point)}</a> : <p>{label || address || "Location unavailable"}</p>}
            {address && label && address !== label && <p className="text-slate-600">{address}</p>}{landmark && <p className="text-slate-600">Landmark {landmark}</p>}
          </div>
        </div>;
      })}
    </div>
    {trip.loading && <p className="break-words text-sm">{[trip.loading.type, trip.loading.weightKg + " kg", trip.loading.helper ? "Helper required" : "No helper", trip.loading.description].filter(Boolean).join(" · ")}</p>}
    {!trip.loading && trip.passengers > 0 && <p className="text-sm">{trip.passengers} passenger{trip.passengers === 1 ? "" : "s"}</p>}
    {trip.instructions && <p className="break-words text-sm"><strong>Instructions </strong>{trip.instructions}</p>}
    {bounds && <div className="flex flex-wrap gap-2"><button type="button" className={secondary} aria-expanded={showMap} onClick={() => setShowMap(!showMap)}>{showMap ? "Hide route preview" : "Show route preview"}</button>
      <a className={secondary} href={directions} target="_blank" rel="noopener noreferrer">Open in Google Maps</a></div>}
    {showMap && <><GoogleTransportMap readOnly bounds={bounds} pickup={trip.pickup} drop={trip.drop}
      pickupLabel={trip.pickupLabel} dropLabel={trip.dropLabel} durationSeconds={trip.durationSeconds} route={trip.routeGeometry} />
      {!trip.routeGeometry && <p className="text-xs text-slate-600">This booking has saved pins. Open in Google Maps for directions.</p>}</>}
  </Section>;
}

export function Fare({ booking }) {
  const { fare } = booking;
  const money = (minor) => fareAmount(minor, fare.currency);
  const rows = [
    ["Starting fare", fare.startingMinor], ["Distance charge", fare.distanceMinor], ["Minimum fare adjustment", fare.minimumAdjustmentMinor || null],
    ["Loading helper", fare.helperMinor || null], ...(fare.extras || []).map((charge) => [charge.label, charge.amountMinor]),
    ["Ride fare subtotal", fare.rideFareSubtotalMinor ?? fare.totalMinor], ["Platform fee", fare.platformFeeMinor ?? 0], [fare.taxName || "Tax", fare.taxMinor ?? 0],
  ];
  return <Section title="Fare and payment breakdown">
    <dl className="grid gap-2 text-sm">{rows.filter(([, amount]) => Number.isFinite(amount)).map(([label, amount], index) =>
      <div key={label + index} className="flex justify-between gap-3"><dt className="break-words">{label}</dt><dd className="shrink-0 tabular-nums">{money(amount)}</dd></div>)}
      <div className="flex justify-between gap-3 border-t border-slate-200 pt-3 font-bold"><dt>Total payable</dt><dd>{money(fare.totalMinor)}</dd></div>
    </dl>
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>Payment method · Cash</span><PaymentBadge booking={booking} /></div>
  </Section>;
}

export function Assignment({ candidates, walletRule, current, selected, onSelect, onConfirm, loading, busy }) {
  const [query, setQuery] = useState("");
  const search = query.trim().toLowerCase();
  const matches = candidates.filter((driver) => driver.id !== current?.vehicleId && [driver.vendorName, driver.mobile, driver.registrationNumber, driver.city, driver.vehicleTypeName]
    .some((value) => value?.toLowerCase().includes(search)));
  return <Section title={current ? "Reassign driver" : "Assign driver"}>
    <label className="grid gap-1 text-sm font-medium">Search drivers<input className={input} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, phone or vehicle number" /></label>
    {loading ? <Skeleton label="Loading eligible drivers" /> : matches.length ? <fieldset className="grid max-h-64 gap-2 overflow-y-auto p-1">
      <legend className="sr-only">Driver and vehicle</legend>
      {matches.map((driver) => <label key={driver.id} className={"flex cursor-pointer items-start gap-2 rounded-xl border p-2 text-sm " + (selected?.id === driver.id ? "border-blue-600 bg-blue-50" : "border-slate-200")}>
        <input className="mt-1" type="radio" name="vehicleId" value={driver.id} checked={selected?.id === driver.id} onChange={() => onSelect(driver.id)} />
        <span className="min-w-0 flex-1"><strong className="break-words">{driver.vendorName}</strong>
          <span className="block break-words text-xs text-slate-600">{[driver.mobile, driver.vehicleTypeName, driver.registrationNumber, driver.city].filter(Boolean).join(" · ")}</span>
          <span className="block text-xs text-slate-600">{driver.verification} · {driver.availability} · Wallet {driver.walletStatus} · {fareAmount(driver.availableMinor)} available</span>
        </span>
      </label>)}
    </fieldset> : <p role="status" className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{search ? "No drivers match this search." : "No matching driver and vehicle are available."}</p>}
    {selected && <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex flex-wrap justify-between gap-2"><strong>{selected.vendorName}</strong><Badge tone={selected.walletEligible ? "green" : "amber"}>
        {!selected.walletEnforced ? "Wallet enforcement off" : selected.walletEligible ? "Eligible for assignment" : "Wallet requirements not met"}
      </Badge></div>
      <dl className="grid grid-cols-2 gap-3 text-xs">{[
        ["Total wallet balance", selected.balanceMinor], ["Available balance", selected.availableMinor], ["Platform fee reservation", walletRule?.feeMinor ?? 0],
        ...(walletRule?.taxMinor ? [["Tax reservation", walletRule.taxMinor]] : []), ["Total required reservation", selected.requiredMinor],
        ["Available after reservation", selected.afterReservationMinor], ...(selected.walletMinimumMinor > selected.requiredMinor ? [["Minimum for assignment", selected.walletMinimumMinor]] : []),
      ].map(([label, value]) => <div key={label}><dt className="text-slate-600">{label}</dt><dd className="break-words text-sm font-bold tabular-nums">{fareAmount(value)}</dd></div>)}</dl>
      {!selected.walletEligible && <Link href={walletPath} className={secondary}>Recharge Wallet</Link>}
    </div>}
    <button className={primary} type="button" disabled={busy || loading || !selected?.walletEligible} onClick={onConfirm}>{current ? "Reassign Driver" : "Assign Driver"}</button>
  </Section>;
}

export function Timeline({ booking }) {
  const reached = new Set(booking.history.map((item) => item.toStatus));
  return <Section title="Booking timeline"><ol className="ml-2 border-l border-slate-200">
    {booking.history.map((item) => <li className="relative break-words pb-3 pl-4 text-sm last:pb-0" key={item.id}>
      <span aria-hidden="true" className={"absolute -left-1.5 top-1 size-3 rounded-full border-2 border-white " + (item.toStatus === "cancelled" ? "bg-red-600" : "bg-blue-600")} />
      <p className="font-semibold">{eventLabels[item.event] || statusLabels[item.toStatus]}</p><p className="text-xs text-slate-600">{date(item.createdAt)} · {item.actor}</p>
      {item.reason && <p className="text-xs text-slate-700">{item.reason}</p>}
    </li>)}
    {booking.status !== "cancelled" && milestones.filter((status) => !reached.has(status)).map((status) =>
      <li className="relative pb-3 pl-4 text-sm text-slate-500 last:pb-0" key={status}><span aria-hidden="true" className="absolute -left-1.5 top-1 size-3 rounded-full border-2 border-white bg-slate-300" />{status === "completed" ? "Ride Completed" : statusLabels[status]}</li>)}
  </ol></Section>;
}

export function Settlement({ booking, onStatement, statement }) {
  const rows = booking.walletDispatch?.settlement || [];
  const { settlementFeeMinor, settlementTaxMinor, settlementTotalMinor } = booking.walletDispatch || {};
  const applied = rows.some((row) => row.kind === "fee" || row.kind === "tax");
  return <Section title="Wallet settlement">
    <Badge tone={applied ? "green" : "blue"}>{applied ? (rows.some((row) => row.kind === "reversal") ? "Settled · reversal recorded" : "Settled") : "No wallet deduction recorded"}</Badge>
    {applied && <><dl className="grid gap-1 text-sm">
      {[["Net platform fee deducted", settlementFeeMinor], ["Net tax deducted", settlementTaxMinor], ["Net total deduction", settlementTotalMinor]].map(([label, amount]) =>
        <div className="flex justify-between gap-2" key={label}><dt>{label}</dt><dd className="font-semibold">{fareAmount(amount)}</dd></div>)}
    </dl>
    <ul className="grid gap-2 text-xs">{rows.map((row) => <li key={row.id} className="break-all border-t border-slate-100 pt-2">
      <p>{row.kind === "fee" ? "Platform fee" : row.kind === "tax" ? "Tax" : "Reversal"} · {date(row.createdAt)}</p><p className="font-mono">{row.id}</p>
      <Link className="font-semibold text-blue-700 underline" href={walletPath + "?transaction=" + encodeURIComponent(row.id)}>View Wallet Transaction</Link>
    </li>)}</ul>
    {booking.cashCollectedAt && <button type="button" className={secondary} onClick={onStatement}>Share wallet statement</button>}
    {statement && <><pre className="whitespace-pre-wrap break-words text-sm">{statement.message}</pre>
      <a className={primary} href={statement.url} target="_blank" rel="noopener noreferrer">Open WhatsApp wallet statement</a></>}</>}
  </Section>;
}
