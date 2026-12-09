"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CUSTOMER_AUTH_STORAGE_KEY, decodeJwtPayload, readStoredAuthToken } from "@/lib/session";
import { fareAmount, mapPinUrl, statusLabels, transportPath, transportRequest, tripAddress } from "@/lib/transport";

const input = "w-full rounded-xl border border-tn-border bg-white px-3 py-2";
const button = "tn-btn tn-btn-primary";

function currentCustomer() {
  const token = readStoredAuthToken(CUSTOMER_AUTH_STORAGE_KEY);
  const account = decodeJwtPayload(token);
  return account?.userId && account.exp > Date.now() / 1000 ? account : null;
}

async function ensureCustomerSession(contactNumber) {
  const account = currentCustomer();
  if (account?.contactNumber === contactNumber) return account;
  const { data, token } = await transportRequest("/api/v1/auth/login", { method: "POST", body: { contactNumber } });
  window.sessionStorage.setItem(CUSTOMER_AUTH_STORAGE_KEY, JSON.stringify({ token, user: data }));
  return decodeJwtPayload(token) || data;
}

function tripPayload(vehicle, form, cityKey, places) {
  const values = {
    cityKey, vehicleTypeId: vehicle.id, pickup: places.pickup.coordinates, drop: places.drop.coordinates,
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

function FareBreakdown({ fare }) {
  const rows = [
    ["Starting fare", fare.startingMinor], ["Distance charge", fare.distanceMinor],
    ...(fare.minimumAdjustmentMinor ? [["Minimum fare adjustment", fare.minimumAdjustmentMinor]] : []),
    ...(fare.helperMinor ? [["Helper", fare.helperMinor]] : []), ...fare.extras.map((charge) => [charge.label, charge.amountMinor]),
    ["Total fare", fare.totalMinor],
  ];
  return <dl className="grid gap-1 text-sm">{rows.map(([label, amount], index) => (
    <div key={index} className={`flex justify-between gap-2 ${index === rows.length - 1 ? "mt-2 border-t border-tn-border pt-2 font-bold" : ""}`}><dt>{label}</dt><dd>{fareAmount(amount, fare.currency)}</dd></div>
  ))}</dl>;
}

export function TransportCheckout({ cityKey, places, route, preferredSubcategory, refreshRoute, routeLoading }) {
  const [vehicles, setVehicles] = useState([]);
  const [selected, setSelected] = useState("");
  const [confirmed, setConfirmed] = useState(null);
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
    if (!/^\d{8,15}$/.test(normalizedPhone)) return setError("Enter a valid phone number with 8 to 15 digits.");
    setBusy(true);
    setError("");
    try {
      await ensureCustomerSession(normalizedPhone);
      const trip = tripPayload(vehicle, form, cityKey, places);
      const quoteResponse = await transportRequest(transportPath + "/fare-estimate", { method: "POST", body: { ...trip, routeToken: route?.routeToken } });
      setQuote(quoteResponse.data);
      const bookingResponse = await transportRequest(transportPath + "/bookings", {
        method: "POST", body: { quoteId: quoteResponse.data.id, quoteToken: quoteResponse.data.quoteToken, customerName: customerName.trim() },
      });
      setConfirmed(bookingResponse.data);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  if (confirmed) return (
    <section className="grid gap-3 rounded-2xl border border-tn-green/30 bg-tn-green/5 p-4" role="status">
      <h2 className="text-xl font-bold text-tn-blue-deep">Booking request received</h2>
      <p className="text-sm leading-relaxed">Your booking request has been received successfully. Your assigned driver will contact you shortly to confirm your pickup location.</p>
      <div className="grid gap-1 rounded-xl bg-white p-3 text-sm">
        <p><strong>Booking reference:</strong> {confirmed.id}</p><p><strong>Vehicle:</strong> {confirmed.trip.vehicleName}</p>
        <p><strong>Pickup:</strong> {tripAddress(confirmed.trip.pickupAddress, confirmed.trip.pickupLandmark, confirmed.trip.pickup)}</p>
        <p><strong>Drop:</strong> {tripAddress(confirmed.trip.dropAddress, confirmed.trip.dropLandmark, confirmed.trip.drop)}</p>
        <p><strong>Fare:</strong> {fareAmount(confirmed.fare.totalMinor, confirmed.fare.currency)}</p>
        <p><strong>Payment:</strong> Cash · <strong>Status:</strong> {statusLabels[confirmed.status]}</p>
      </div>
      <Link className={`${button} w-fit`} href={`/bookings?type=transport&bookingId=${encodeURIComponent(confirmed.id)}`}>View Booking</Link>
    </section>
  );

  return (
    <section className="grid gap-4 border-t border-tn-border pt-4">
      <div><h2 className="text-lg font-bold text-tn-blue-deep">Choose your vehicle</h2>{route && <p className="mt-1 text-sm text-tn-muted">{(route.distanceMetres / 1000).toFixed(2)} km · About {Math.ceil(route.durationSeconds / 60)} min</p>}</div>
      {vehicles.length > 0 && (
        <form ref={formRef} onSubmit={submit} className="grid gap-4">
          <div className="grid gap-3">
            {vehicles.map((item) => (
              <label key={item.id} className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-3 transition ${selected === String(item.id) ? "border-tn-blue bg-tn-blue/5 shadow-sm" : "border-tn-border bg-white"}`}>
                <input type="radio" name="vehicle" value={item.id} checked={selected === String(item.id)} onChange={() => { setSelected(String(item.id)); setQuote(null); }} />
                {item.image && <img width="64" height="64" src={item.image} alt="" className="size-16 rounded-xl object-cover" />}
                <span className="min-w-0 flex-1"><strong className="block text-base">{item.name}</strong><span className="block text-sm text-tn-muted">{item.requiresGoods ? `Capacity: ${item.loadingCapacityKg} kg` : `Capacity: ${item.passengerCapacity} passengers`}</span><span className="block text-sm font-bold text-tn-blue">{fareAmount(item.preview.totalMinor, item.preview.currency)}</span></span>
              </label>
            ))}
          </div>
          {vehicle?.requiresGoods ? (
            <div className="grid gap-2 rounded-xl border border-tn-border bg-slate-50 p-3"><p className="font-semibold">Goods details</p><label className="grid gap-1 text-sm">Goods type<input name="goods" required maxLength={100} className={input} /></label><label className="grid gap-1 text-sm">Approximate weight (kg)<input name="weight" required type="number" min="1" max={vehicle.loadingCapacityKg} className={input} /></label><label className="grid gap-1 text-sm">Goods description<textarea name="description" maxLength={300} className={input} /></label><label className="flex gap-2 text-sm"><input name="helper" type="checkbox" /> Include a helper</label></div>
          ) : vehicle && <label className="grid gap-1 text-sm">Passengers<input name="passengers" type="number" min="1" max={vehicle.passengerCapacity} defaultValue="1" required className={input} /></label>}
          <div className="grid gap-2 rounded-xl border border-tn-border bg-white p-3"><p className="font-semibold">Your details</p><label className="grid gap-1 text-sm">Full name<input name="customerName" value={customerName} onChange={(event) => setCustomerName(event.target.value)} required maxLength={120} className={input} /></label><label className="grid gap-1 text-sm">Phone number<input name="contactNumber" value={contactNumber} onChange={(event) => setContactNumber(event.target.value.replace(/\D/g, "").slice(0, 15))} required inputMode="tel" className={input} /></label></div>
          <label className="grid gap-1 text-sm">Additional instructions (optional)<textarea name="instructions" maxLength={400} className={input} /></label>
          <div className="rounded-xl border border-tn-border bg-slate-50 p-3"><p className="mb-2 font-semibold">Estimated fare</p><FareBreakdown fare={quote?.fare || vehicle.preview} /><p className="mt-2 text-sm text-tn-muted">Payment method: Cash</p></div>
          <button className={button} type="submit" disabled={busy || routeLoading || !vehicle}>{busy ? "Submitting booking…" : "Confirm cash booking"}</button>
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
      {bookings?.map((booking) => <article key={booking.id} className="grid gap-2 rounded-2xl border border-tn-border bg-white p-4"><h2 className="font-bold">{booking.trip.vehicleName} · {statusLabels[booking.status]}</h2><p className="break-all text-sm"><strong>Reference:</strong> {booking.id}</p><p><strong>Fare:</strong> {fareAmount(booking.fare.totalMinor, booking.fare.currency)} · {booking.cashCollectedAt ? "Cash Collected" : "Cash Pending"}</p>{[["Pickup", "pickup"], ["Drop", "drop"]].map(([label, kind]) => <a key={kind} className="break-words text-sm text-tn-blue" href={mapPinUrl(booking.trip[kind])} target="_blank" rel="noreferrer">{label}: {tripAddress(booking.trip[kind + "Address"], booking.trip[kind + "Landmark"], booking.trip[kind])}</a>)}{booking.driver && <p><strong>Driver:</strong> {booking.driver.name} · <a href={`tel:${booking.driver.mobile}`}>{booking.driver.mobile}</a></p>}{booking.history?.length > 0 && <ol className="grid gap-1 text-sm text-tn-muted">{booking.history.map((item, index) => <li key={index}>{item.event === "cash" ? "Cash Collected" : statusLabels[item.toStatus]} · {new Date(item.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}{item.reason && ` · ${item.reason}`}</li>)}</ol>}{["requested", "assigned", "confirmed"].includes(booking.status) && <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => cancel(event, booking)}><label className="grid gap-1 text-sm">Cancellation reason<input className={input} required maxLength={300} name="reason" /></label><button type="submit" disabled={Boolean(working)} className="tn-btn tn-btn-outline">Cancel booking</button></form>}</article>)}
      {bookings && <div className="flex gap-3"><button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page}</span><button type="button" disabled={bookings.length < 25} onClick={() => setPage(page + 1)}>Next</button></div>}
    </section>
  );
}
