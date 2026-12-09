"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CUSTOMER_AUTH_STORAGE_KEY, decodeJwtPayload, readStoredAuthToken } from "@/lib/session";
import { fareAmount, forgetTransportSession, mapPinUrl, statusLabels, transportPath, transportRequest, transportSession, tripAddress, verifyTransportCode } from "@/lib/transport";

const input = "w-full rounded-xl border border-tn-border bg-white px-3 py-2";
const button = "tn-btn tn-btn-primary";

export function TransportVerification({ onVerified }) {
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    const account = decodeJwtPayload(readStoredAuthToken(CUSTOMER_AUTH_STORAGE_KEY));
    setSignedIn(Boolean(account?.userId && account.exp > Date.now() / 1000));
  }, []);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (!signedIn) {
        const { data, token } = await transportRequest("/api/v1/auth/login", {
          method: "POST", body: { contactNumber: phone.replace(/\D/g, "") },
        });
        forgetTransportSession();
        window.sessionStorage.setItem(CUSTOMER_AUTH_STORAGE_KEY, JSON.stringify({ token, user: data }));
        setSignedIn(true);
      } else {
        await verifyTransportCode(code);
        onVerified();
      }
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-2 rounded-xl border border-tn-border p-3">
      {signedIn ? (
        <>
          <p className="text-sm">Contact TownNeed support from your registered phone to receive a verification code.</p>
          <Link className="font-semibold text-tn-blue" href="/contact" target="_blank" rel="noopener noreferrer">Contact TownNeed</Link>
          <label className="grid gap-1 text-sm font-semibold">Verification code
            <input className={input} inputMode="numeric" autoComplete="one-time-code" maxLength={6}
              pattern="[0-9]{6}" required value={code} onChange={(event) => setCode(event.target.value)} />
          </label>
          <button className={button} disabled={busy} type="submit">Verify phone</button>
        </>
      ) : (
        <>
          <label className="grid gap-1 text-sm font-semibold">TownNeed phone number
            <input className={input} type="tel" autoComplete="tel" required value={phone}
              onChange={(event) => setPhone(event.target.value)} />
          </label>
          <button className={button} disabled={busy} type="submit">Continue with phone</button>
        </>
      )}
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
    </form>
  );
}

function FareBreakdown({ fare }) {
  const rows = [
    ["Starting fare", fare.startingMinor],
    ["Distance charge", fare.distanceMinor],
    ...(fare.minimumAdjustmentMinor ? [["Minimum fare adjustment", fare.minimumAdjustmentMinor]] : []),
    ...(fare.helperMinor ? [["Helper", fare.helperMinor]] : []),
    ...fare.extras.map((charge) => [charge.label, charge.amountMinor]),
    ["Total payable", fare.totalMinor],
  ];
  return <dl className="grid gap-1 text-sm">{rows.map(([label, amount], index) => (
    <div key={index} className="flex justify-between gap-2"><dt>{label}</dt><dd>{fareAmount(amount, fare.currency)}</dd></div>
  ))}</dl>;
}

export function TransportCheckout({ cityKey, places, preferredSubcategory }) {
  const [vehicles, setVehicles] = useState([]);
  const [selected, setSelected] = useState("");
  const [verified, setVerified] = useState(false);
  const [quote, setQuote] = useState(null);
  const [verificationOpen, setVerificationOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [expired, setExpired] = useState(false);
  const currentRequest = useRef(null);
  const vehicle = vehicles.find((item) => String(item.id) === selected);

  useEffect(() => {
    const controller = new AbortController();
    setVerified(Boolean(transportSession()));
    transportRequest(transportPath + "/vehicle-estimates", {
      method: "POST", body: { cityKey, pickup: places.pickup.coordinates, drop: places.drop.coordinates }, signal: controller.signal,
    })
      .then(({ data }) => {
        setVehicles(data);
        const preferred = data.find((item) => String(item.subcategoryId) === preferredSubcategory);
        setSelected(String(preferred?.id ?? data[0]?.id ?? ""));
        if (!data.length) setError("Transport vehicles are currently unavailable for this city.");
      }).catch((failure) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => {
      controller.abort();
      currentRequest.current?.abort();
    };
  }, [cityKey, places.pickup.coordinates, places.drop.coordinates, preferredSubcategory]);

  useEffect(() => {
    if (!quote) return undefined;
    setExpired(false);
    const timer = setTimeout(() => setExpired(true), Math.max(0, new Date(quote.expiresAt).getTime() - Date.now()));
    return () => clearTimeout(timer);
  }, [quote]);

  async function request(path, body, progress) {
    const controller = new AbortController();
    currentRequest.current?.abort();
    currentRequest.current = controller;
    setBusy(progress);
    setError("");
    try {
      const { data } = await transportRequest(transportPath + path, {
        method: "POST", body, verified: progress === "booking", signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        if (progress === "quote") setQuote(data);
        else setConfirmed(data);
      }
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (failure.status === 401 && progress === "booking") {
        forgetTransportSession();
        setVerified(false);
        setVerificationOpen(true);
      }
      setError(failure.message);
    } finally {
      if (!controller.signal.aborted) setBusy("");
    }
  }

  function estimate(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setQuote(null);
    setVerificationOpen(false);
    request("/fare-estimate", {
      cityKey, vehicleTypeId: vehicle.id,
      pickup: places.pickup.coordinates, drop: places.drop.coordinates,
      pickupAddress: places.pickup.address, dropAddress: places.drop.address,
      pickupLandmark: places.pickup.landmark, dropLandmark: places.drop.landmark,
      passengers: Number(form.get("passengers")), instructions: form.get("instructions"),
      ...(vehicle.requiresGoods ? { loading: {
        type: form.get("goods"), weightKg: Number(form.get("weight")),
        description: form.get("description"), helper: form.has("helper"),
      } } : {}),
    }, "quote");
  }

  if (confirmed) return (
    <section className="rounded-xl border border-tn-border p-4" role="status">
      <h2 className="font-semibold">Ride requested</h2>
      <p className="text-sm">Your ride request has been received. Our team is assigning a driver. You will receive the driver details once your booking is confirmed.</p>
      <p className="mt-2 break-all text-sm">Booking ID {confirmed.id}</p>
      <Link className="font-semibold text-tn-blue" href="/bookings?type=transport">View My Bookings</Link>
    </section>
  );

  return (
    <section className="grid gap-3 border-t border-tn-border pt-4">
      <h2 className="text-lg font-bold text-tn-blue-deep">Choose your vehicle</h2>
      {vehicles.length > 0 && (
        <form onSubmit={estimate} onChange={() => setQuote(null)} className="grid gap-3">
          <fieldset disabled={Boolean(busy)} className="grid gap-3">
            <div className="grid gap-2">
              {vehicles.map((item) => (
                <label key={item.id} className="flex items-center gap-3 rounded-xl border border-tn-border p-3 has-[:checked]:border-tn-blue">
                  <input type="radio" name="vehicle" value={item.id} checked={selected === String(item.id)}
                    onChange={() => setSelected(String(item.id))} />
                  {item.image && <img width="52" height="52" src={item.image} alt="" className="size-12 rounded-lg object-cover" />}
                  <span><strong className="block">{item.name}</strong>
                    <span className="block text-sm text-tn-muted">{item.description}</span>
                    <span className="block text-sm">{item.requiresGoods ? `Up to ${item.loadingCapacityKg} kg` : `Up to ${item.passengerCapacity} passengers`}</span>
                    <span className="block text-sm font-semibold">{item.requiresGoods ? "From " : "Estimated "}{fareAmount(item.preview.totalMinor, item.preview.currency)}</span>
                  </span>
                </label>
              ))}
            </div>
            {vehicle?.requiresGoods ? (
              <div className="grid gap-2">
                <label>Goods type<input name="goods" required maxLength={100} className={input} /></label>
                <label>Approximate weight (kg)<input name="weight" required type="number" min="1" max={vehicle.loadingCapacityKg} className={input} /></label>
                <label>Goods description<textarea name="description" maxLength={300} className={input} /></label>
                <label className="flex gap-2"><input name="helper" type="checkbox" />Include a helper</label>
              </div>
            ) : vehicle && (
              <label>Passengers<input name="passengers" type="number" min="1" max={vehicle.passengerCapacity} defaultValue="1" required className={input} /></label>
            )}
            <label>Additional instructions<textarea name="instructions" maxLength={400} className={input} /></label>
            <button className={button} type="submit" disabled={!vehicle}>{busy === "quote" ? "Calculating fare…" : "Calculate fare"}</button>
          </fieldset>
        </form>
      )}
       {quote && (
        <div className="grid gap-3 rounded-xl border border-tn-border p-3">
          <h3 className="font-semibold">Review your ride</h3>
          <p className="text-sm">{quote.trip.vehicleName} · {(quote.trip.distanceMetres / 1000).toFixed(2)} km · About {Math.ceil(quote.trip.durationSeconds / 60)} min</p>
          <p className="text-sm">Pickup {tripAddress(quote.trip.pickupAddress, quote.trip.pickupLandmark, quote.trip.pickup)}</p>
          <p className="text-sm">Drop {tripAddress(quote.trip.dropAddress, quote.trip.dropLandmark, quote.trip.drop)}</p>
          <p className="text-sm">Cash payment</p>
          {quote.trip.loading && <p className="text-sm">{quote.trip.loading.type} · {quote.trip.loading.weightKg} kg · {quote.trip.loading.helper ? "Helper requested" : "No helper"}</p>}
          <FareBreakdown fare={quote.fare} />
          {expired && <p role="status" className="text-sm">Fare quote expired. Calculate a new fare to continue.</p>}
          <button type="button" className={button} disabled={Boolean(busy) || expired}
            onClick={() => {
              if (transportSession()) request("/bookings", { quoteId: quote.id, quoteToken: quote.quoteToken }, "booking");
              else {
                setVerified(false);
                setVerificationOpen(true);
              }
            }}>{busy === "booking" ? "Confirming…" : "Confirm cash booking"}</button>
          {verificationOpen && !verified && (
            <TransportVerification onVerified={() => { setVerified(true); setError(""); }} />
          )}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </section>
  );
}

export function TransportBookings() {
  const [verified, setVerified] = useState(false);
  const [bookings, setBookings] = useState(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [working, setWorking] = useState("");
  useEffect(() => { setVerified(Boolean(transportSession())); }, []);

  useEffect(() => {
    if (!verified) return undefined;
    const controller = new AbortController();
    async function refresh() {
      try {
        const { data } = await transportRequest(transportPath + "/bookings?page=" + page, { verified: true, signal: controller.signal });
        if (!controller.signal.aborted) setBookings(data);
      } catch (failure) {
        if (controller.signal.aborted) return;
        if (failure.status === 401) {
          forgetTransportSession();
          setBookings(null);
          setVerified(false);
        } else setError(failure.message);
      }
    }
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [verified, page]);

  async function cancel(event, booking) {
    event.preventDefault();
    setWorking(booking.id);
    setError("");
    const reason = new FormData(event.currentTarget).get("reason");
    try {
      const { data } = await transportRequest(transportPath + "/bookings/" + booking.id + "/cancel", { verified: true, method: "POST", body: { reason } });
      setBookings((current) => current.map((item) => item.id === data.id ? data : item));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setWorking("");
    }
  }

  return (
    <section className="tn-container grid gap-4 py-8">
      <h1 className="text-3xl font-bold text-tn-blue-deep">My transport bookings</h1>
      <Link href="/bookings" className="font-semibold text-tn-blue">Service bookings</Link>
      {!verified && <TransportVerification onVerified={() => setVerified(true)} />}
      {verified && !bookings && !error && <p role="status">Loading your transport bookings…</p>}
      {bookings?.length === 0 && <p>No transport bookings on this page.</p>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {bookings?.map((booking) => (
        <article key={booking.id} className="grid gap-2 rounded-2xl border border-tn-border bg-white p-4">
          <h2 className="font-bold">{booking.trip.vehicleName} · {statusLabels[booking.status]}</h2>
          <p className="break-all text-sm">{booking.id}</p>
          <p>{fareAmount(booking.fare.totalMinor, booking.fare.currency)} · {booking.cashCollectedAt ? "Cash Collected" : "Cash Pending"}</p>
          <p>{(booking.trip.distanceMetres / 1000).toFixed(2)} km</p>
          {["pickup", "drop"].map((kind) => (
            <a key={kind} className="break-words text-sm text-tn-blue" href={mapPinUrl(booking.trip[kind])} target="_blank" rel="noreferrer">
              {kind === "pickup" ? "Pickup" : "Drop"} {tripAddress(booking.trip[kind + "Address"], booking.trip[kind + "Landmark"], booking.trip[kind])}
            </a>
          ))}
          {booking.driver && <p>{booking.driver.name} · <a href={"tel:" + booking.driver.mobile}>{booking.driver.mobile}</a> · {booking.driver.registrationNumber}</p>}
          <ol className="grid gap-1 text-sm">{booking.history.map((item, index) => (
            <li key={index}>{item.event === "cash" ? "Cash Collected" : statusLabels[item.toStatus]} · {new Date(item.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}{item.reason && ` · ${item.reason}`}</li>
          ))}</ol>
          {["requested", "assigned", "confirmed"].includes(booking.status) && (
            <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => cancel(event, booking)}>
              <label className="grid gap-1 text-sm">Cancellation reason<input className={input} required maxLength={300} name="reason" /></label>
              <button type="submit" disabled={Boolean(working)} className="tn-btn tn-btn-outline">Cancel booking</button>
            </form>
          )}
        </article>
      ))}
      {verified && bookings && (
        <div className="flex gap-3">
          <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page}</span>
          <button type="button" disabled={bookings.length < 25} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </section>
  );
}
