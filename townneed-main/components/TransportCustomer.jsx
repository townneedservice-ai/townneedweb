"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CarFront, Package, Users } from "lucide-react";
import { CUSTOMER_AUTH_STORAGE_KEY, decodeJwtPayload, readStoredAuthToken } from "@/lib/session";
import { fareAmount, mapPinUrl, statusLabels, transportBookingReference, transportPath, transportRequest, transportVehicleLabel, tripAddress } from "@/lib/transport";

const input = "w-full rounded-xl border border-tn-border bg-white px-3 py-2";
const button = "tn-btn tn-btn-primary";

function vehicleDescription(vehicle) {
  if (vehicle.description) return vehicle.description;
  const name = String(vehicle.name || "").toLowerCase();
  if (vehicle.requiresGoods || name.includes("loading")) return "Goods and luggage transport";
  if (name.includes("e-rickshaw") || name.includes("e rickshaw")) return "Affordable eco-friendly ride";
  if (name.includes("auto")) return "Everyday city rides";
  if (name.includes("cab") || name.includes("taxi")) return "Comfortable private ride";
  return "Comfortable local ride";
}

function vehicleFallbackImage(vehicle) {
  const name = String(vehicle.name || "").toLowerCase();
  if (vehicle.requiresGoods || name.includes("loading")) return "/vehicles/loading-auto.png";
  if (name.includes("e-rickshaw") || name.includes("e rickshaw")) return "/vehicles/e-rickshaw.png";
  if (name.includes("auto")) return "/vehicles/auto-rickshaw.png";
  if (name.includes("cab") || name.includes("taxi")) return "/vehicles/cab.png";
  return "";
}

export function VehicleImage({ vehicle }) {
  const fallback = vehicleFallbackImage(vehicle);
  const [source, setSource] = useState(vehicle.image || fallback);
  useEffect(() => setSource(vehicle.image || fallback), [vehicle.image, fallback]);
  if (!source) return <CarFront className="h-9 w-9 text-tn-blue" aria-hidden="true" />;
  return <img width="84" height="72" src={source} alt="" className="h-full w-full object-contain p-1" onError={() => setSource(fallback && source !== fallback ? fallback : "")} />;
}

function currentCustomer() {
  const token = readStoredAuthToken(CUSTOMER_AUTH_STORAGE_KEY);
  const account = decodeJwtPayload(token);
  return account?.userId && account.exp > Date.now() / 1000 ? account : null;
}

async function ensureCustomerSession(contactNumber, { renew = false } = {}) {
  const account = currentCustomer();
  if (!renew && account?.contactNumber === contactNumber) return account;
  const { data, token } = await transportRequest("/api/v1/auth/login", { method: "POST", body: { contactNumber } });
  window.sessionStorage.setItem(CUSTOMER_AUTH_STORAGE_KEY, JSON.stringify({ token, user: data }));
  return decodeJwtPayload(token) || data;
}

function tripPayload(vehicle, form, cityKey, places) {
  const values = {
    cityKey, vehicleTypeId: vehicle.id, pickup: places.pickup.coordinates, drop: places.drop.coordinates,
    pickupLabel: places.pickup.query || places.pickup.address, dropLabel: places.drop.query || places.drop.address,
    pickupAddress: places.pickup.address, dropAddress: places.drop.address,
    pickupLandmark: places.pickup.landmark, dropLandmark: places.drop.landmark,
    instructions: form.get("instructions"),
  };
  if (vehicle.requiresGoods) {
    values.loading = { type: form.get("goods"), weightKg: Number(form.get("weight")), description: form.get("description"), helper: form.has("helper") };
  } else {
    values.passengers = Number(form.get("passengers"));
  }
  return values;
}

export function FareBreakdown({ fare }) {
  const rows = [
    ["Starting fare", fare.startingMinor], ["Distance charge", fare.distanceMinor],
    ...(fare.minimumAdjustmentMinor ? [["Minimum fare adjustment", fare.minimumAdjustmentMinor]] : []),
    ...(fare.helperMinor ? [["Helper", fare.helperMinor]] : []), ...fare.extras.map((charge) => [charge.label, charge.amountMinor]),
    ...(fare.rideFareSubtotalMinor != null ? [["Ride fare subtotal", fare.rideFareSubtotalMinor]] : []),
    ...(fare.platformFeeMinor ? [["Platform fee", fare.platformFeeMinor]] : []),
    ...(fare.taxMinor ? [[`${fare.taxName || "Tax"}${fare.taxPercentBps ? ` (${(fare.taxPercentBps / 100).toFixed(2)}%)` : ""}`, fare.taxMinor]] : []),
    ["Final total fare", fare.totalMinor],
  ];
  return <dl className="grid gap-1 text-sm">{rows.map(([label, amount], index) => (
    <div key={index} className={`flex justify-between gap-2 ${index === rows.length - 1 ? "mt-2 border-t border-tn-border pt-2 font-bold" : ""}`}><dt>{label}</dt><dd>{fareAmount(amount, fare.currency)}</dd></div>
  ))}</dl>;
}

export function TransportCheckout({ cityKey, places, route, preferredSubcategory, refreshRoute, routeLoading }) {
  const router = useRouter();
  const [vehicles, setVehicles] = useState([]);
  const [selected, setSelected] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [quote, setQuote] = useState(null);
  const formRef = useRef(null);
  const vehicle = vehicles.find((item) => String(item.id) === selected);

  useEffect(() => {
    const customer = currentCustomer();
    if (!customer) return;
    setCustomerName((value) => value || customer.fullName || "");
    setContactNumber((value) => value || customer.contactNumber || "");
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setQuote(null);
    setError("");
    const timer = setTimeout(() => {
      transportRequest(transportPath + "/vehicle-estimates", {
        method: "POST", body: { cityKey, pickup: places.pickup.coordinates, drop: places.drop.coordinates, routeToken: route?.routeToken }, signal: controller.signal,
      }).then(({ data }) => {
        if (controller.signal.aborted) return;
        setVehicles(data);
        const preferred = data.find((item) => String(item.subcategoryId) === preferredSubcategory);
        setSelected((current) => data.some((item) => String(item.id) === current)
          ? current : String(preferred?.id ?? data[0]?.id ?? ""));
        if (!data.length) setError("Transport vehicles are currently unavailable for this city.");
      }).catch((failure) => { if (!controller.signal.aborted) setError(failure.message); });
    }, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [cityKey, places.pickup.coordinates, places.drop.coordinates, preferredSubcategory, route?.routeToken]);

  async function submit(event) {
    event.preventDefault();
    if (!vehicle || routeLoading) return;
    const form = new FormData(event.currentTarget);
    const normalizedPhone = contactNumber.replace(/\D/g, "");
    if (!customerName.trim()) return setError("Enter your name.");
    if (!/^\d{10}$/.test(normalizedPhone)) return setError("Enter a valid 10-digit phone number.");
    setBusy(true);
    setError("");
    try {
      await ensureCustomerSession(normalizedPhone);
      const trip = tripPayload(vehicle, form, cityKey, places);
      const quoteResponse = await transportRequest(transportPath + "/fare-estimate", { method: "POST", body: { ...trip, routeToken: route?.routeToken } });
      setQuote(quoteResponse.data);
      const saveBooking = () => transportRequest(transportPath + "/bookings", {
        method: "POST", body: { quoteId: quoteResponse.data.id, quoteToken: quoteResponse.data.quoteToken, customerName: customerName.trim() },
      });
      let bookingResponse;
      try {
        bookingResponse = await saveBooking();
      } catch (failure) {
        if (failure.status !== 401) throw failure;
        // The server may reject a locally unexpired token after its signing key changes.
        await ensureCustomerSession(normalizedPhone, { renew: true });
        bookingResponse = await saveBooking();
      }
      router.replace(`/transport/booking/success/${encodeURIComponent(bookingResponse.data.id)}`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="grid gap-4 border-t border-tn-border pt-4">
      <div><h2 className="text-lg font-bold text-tn-blue-deep">Choose your vehicle</h2>{route && <p className="mt-1 text-sm text-tn-muted">{(route.distanceMetres / 1000).toFixed(2)} km · About {Math.ceil(route.durationSeconds / 60)} min</p>}</div>
      {vehicles.length > 0 && (
        <form ref={formRef} onSubmit={submit} className="grid gap-4">
          <div className="grid gap-3" role="radiogroup" aria-label="Choose your vehicle">
            {vehicles.map((item) => (
              <label key={item.id} className={`group grid cursor-pointer grid-cols-[60px_minmax(0,1fr)_auto] items-center gap-2 rounded-2xl border p-2.5 transition-all focus-within:ring-2 focus-within:ring-tn-blue/30 sm:grid-cols-[84px_minmax(0,1fr)_auto] sm:gap-4 sm:p-4 ${selected === String(item.id) ? "border-tn-blue bg-tn-blue/5 shadow-[0_10px_24px_-18px_rgba(5,84,251,0.7)]" : "border-tn-border bg-white hover:border-tn-blue/50 hover:bg-tn-blue/[0.02]"}`}>
                <input className="sr-only" type="radio" name="vehicle" value={item.id} checked={selected === String(item.id)} onChange={() => { setSelected(String(item.id)); setQuote(null); }} />
                <span className="grid h-[58px] w-[60px] place-items-center overflow-hidden rounded-xl bg-slate-100 sm:h-[72px] sm:w-[84px]">
                  <VehicleImage vehicle={item} />
                </span>
                <span className="min-w-0"><strong className="block truncate text-base font-bold text-tn-ink sm:text-[17px]">{transportVehicleLabel(item.name)}</strong><span className="mt-1 flex items-center gap-1.5 text-xs text-tn-muted">{item.requiresGoods ? <Package className="h-3.5 w-3.5" aria-hidden="true" /> : <Users className="h-3.5 w-3.5" aria-hidden="true" />}{item.requiresGoods ? `Up to ${item.loadingCapacityKg} kg` : `${item.passengerCapacity} passengers`}</span><span className="mt-1 block truncate text-xs text-tn-muted">{vehicleDescription(item)}</span></span>
                <span className="flex min-w-0 flex-col items-end gap-2"><strong className="whitespace-nowrap text-sm font-bold text-tn-blue-deep sm:text-base">{fareAmount(item.preview.totalMinor, item.preview.currency)}</strong><span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border-2 ${selected === String(item.id) ? "border-tn-blue bg-tn-blue" : "border-slate-300 bg-white"}`} aria-hidden="true">{selected === String(item.id) && <span className="h-1.5 w-1.5 rounded-full bg-white" />}</span></span>
              </label>
            ))}
          </div>
          {vehicle?.requiresGoods ? (
            <div className="grid gap-2 rounded-xl border border-tn-border bg-slate-50 p-3"><p className="font-semibold">Goods details</p><label className="grid gap-1 text-sm">Goods type<input name="goods" required maxLength={100} className={input} /></label><label className="grid gap-1 text-sm">Approximate weight (kg)<input name="weight" required type="number" min="1" max={vehicle.loadingCapacityKg} className={input} /></label><label className="grid gap-1 text-sm">Goods description<textarea name="description" maxLength={300} className={input} /></label><label className="flex gap-2 text-sm"><input name="helper" type="checkbox" /> Include a helper</label></div>
          ) : vehicle && <label className="grid gap-1 text-sm">Passengers<input name="passengers" type="number" min="1" max={vehicle.passengerCapacity} defaultValue="1" required className={input} /></label>}
          <div className="grid gap-2 rounded-xl border border-tn-border bg-white p-3"><p className="font-semibold">Your details</p><label className="grid gap-1 text-sm">Full name<input name="customerName" value={customerName} onChange={(event) => setCustomerName(event.target.value)} required maxLength={120} className={input} /></label><label className="grid gap-1 text-sm">Phone number<input name="contactNumber" value={contactNumber} onChange={(event) => setContactNumber(event.target.value.replace(/\D/g, "").slice(0, 10))} required minLength={10} maxLength={10} pattern="[0-9]{10}" inputMode="numeric" className={input} /></label></div>
          <label className="grid gap-1 text-sm">Additional instructions (optional)<textarea name="instructions" maxLength={400} className={input} /></label>
          <div className="rounded-xl border border-tn-border bg-slate-50 p-3"><p className="mb-2 font-semibold">Estimated fare</p><FareBreakdown fare={quote?.fare || vehicle.preview} /><p className="mt-2 text-sm text-tn-muted">Payment method: Cash</p></div>
          <button className={`${button} inline-flex items-center justify-center gap-2`} type="submit" disabled={busy || routeLoading || !vehicle}>{busy && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}{busy ? "Confirming your booking…" : `Confirm ${transportVehicleLabel(vehicle?.name) || "vehicle"} booking`}</button>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {error && refreshRoute && <button type="button" className="tn-btn tn-btn-outline w-fit"
        disabled={busy || routeLoading} onClick={refreshRoute}>Refresh road route</button>}
      {quote && <p className="text-xs text-tn-muted">Fare is locked for this booking request and validated again before confirmation.</p>}
    </section>
  );
}

export function TransportBookings() {
  const [signedIn, setSignedIn] = useState(false);
  const [bookings, setBookings] = useState(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [working, setWorking] = useState("");

  useEffect(() => { setSignedIn(Boolean(currentCustomer())); }, []);
  useEffect(() => {
    if (!signedIn) return undefined;
    const controller = new AbortController();
    async function refresh() {
      try { const { data } = await transportRequest(transportPath + "/bookings?page=" + page, { signal: controller.signal }); if (!controller.signal.aborted) setBookings(data); }
      catch (failure) { if (!controller.signal.aborted) setError(failure.message); }
    }
    refresh(); const timer = setInterval(refresh, 15000); return () => { clearInterval(timer); controller.abort(); };
  }, [signedIn, page]);

  async function cancel(event, booking) {
    event.preventDefault(); setWorking(booking.id); setError("");
    try { const reason = new FormData(event.currentTarget).get("reason"); const { data } = await transportRequest(transportPath + "/bookings/" + booking.id + "/cancel", { method: "POST", body: { reason } }); setBookings((current) => current.map((item) => item.id === data.id ? data : item)); }
    catch (failure) { setError(failure.message); } finally { setWorking(""); }
  }

  if (!signedIn) return <section className="tn-container grid gap-3 py-8"><h1 className="text-3xl font-bold text-tn-blue-deep">My transport bookings</h1><p className="text-sm text-tn-muted">Sign in to view your private transport bookings.</p><Link className={`${button} w-fit`} href="/login?next=/bookings?type=transport">Sign in to continue</Link></section>;

  return (
    <section className="tn-container grid gap-4 py-8"><h1 className="text-3xl font-bold text-tn-blue-deep">My transport bookings</h1><Link href="/bookings" className="font-semibold text-tn-blue">Service bookings</Link>
      {bookings === null && !error && <p role="status">Loading your transport bookings…</p>}{bookings?.length === 0 && <p>No transport bookings on this page.</p>}{error && <p role="alert" className="text-red-700">{error}</p>}
      {bookings?.map((booking) => <article key={booking.id} className="grid gap-3 rounded-2xl border border-tn-border bg-white p-4"><h2 className="font-bold">{booking.trip.vehicleName} · {statusLabels[booking.status]}</h2><p className="break-all text-sm"><strong>Booking ID:</strong> <span className="font-mono font-semibold text-tn-blue-deep">{transportBookingReference(booking.id)}</span></p><div className="grid gap-1 rounded-xl bg-slate-50 p-3 text-sm"><p><strong>Pickup:</strong> <a className="break-words text-tn-blue" href={mapPinUrl(booking.trip.pickup)} target="_blank" rel="noreferrer">{booking.trip.pickupLabel || tripAddress(booking.trip.pickupAddress, booking.trip.pickupLandmark, booking.trip.pickup)}</a></p><p><strong>Drop:</strong> <a className="break-words text-tn-blue" href={mapPinUrl(booking.trip.drop)} target="_blank" rel="noreferrer">{booking.trip.dropLabel || tripAddress(booking.trip.dropAddress, booking.trip.dropLandmark, booking.trip.drop)}</a></p></div><FareBreakdown fare={booking.fare} /><p className="text-sm">Payment: Cash · {booking.cashCollectedAt ? "Cash Collected" : "Cash Pending"}</p>{booking.driver && <p><strong>Driver:</strong> {booking.driver.name} · <a href={`tel:${booking.driver.mobile}`}>{booking.driver.mobile}</a></p>}{booking.history?.length > 0 && <ol className="grid gap-1 text-sm text-tn-muted">{booking.history.map((item, index) => <li key={index}>{item.event === "cash" ? "Cash Collected" : statusLabels[item.toStatus]} · {new Date(item.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}{item.reason && ` · ${item.reason}`}</li>)}</ol>}{["requested", "assigned", "confirmed"].includes(booking.status) && <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => cancel(event, booking)}><label className="grid gap-1 text-sm">Cancellation reason<input className={input} required maxLength={300} name="reason" /></label><button type="submit" disabled={Boolean(working)} className="tn-btn tn-btn-outline">Cancel booking</button></form>}</article>)}
      {bookings && <div className="flex gap-3"><button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page}</span><button type="button" disabled={bookings.length < 25} onClick={() => setPage(page + 1)}>Next</button></div>}
    </section>
  );
}
