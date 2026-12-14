"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, CalendarDays, CarFront, Check, ChevronDown, Copy, MapPin, Phone, Route, XCircle } from "lucide-react";
import { FareBreakdown } from "@/components/TransportCustomer";
import { CUSTOMER_AUTH_STORAGE_KEY, decodeJwtPayload, readStoredAuthToken } from "@/lib/session";
import { fareAmount, mapPinUrl, statusLabels, transportBookingReference, transportRequest, transportPath, tripAddress } from "@/lib/transport";

const button = "tn-btn tn-btn-primary";
const input = "w-full rounded-xl border border-tn-border bg-white px-3 py-2";
const statusTone = { requested: "bg-amber-50 text-amber-700 ring-amber-200", assigned: "bg-blue-50 text-blue-700 ring-blue-200", confirmed: "bg-emerald-50 text-emerald-700 ring-emerald-200", picked_up: "bg-violet-50 text-violet-700 ring-violet-200", completed: "bg-emerald-50 text-emerald-700 ring-emerald-200", cancelled: "bg-red-50 text-red-700 ring-red-200" };

function customerAccount() {
  const token = readStoredAuthToken(CUSTOMER_AUTH_STORAGE_KEY);
  const account = decodeJwtPayload(token);
  return account?.userId && account.exp > Date.now() / 1000 ? account : null;
}

function fallbackImage(booking) {
  const name = String(booking?.trip?.vehicleName || "").toLowerCase();
  if (name.includes("loading")) return "/vehicles/loading-auto.png";
  if (name.includes("e-rickshaw") || name.includes("e rickshaw")) return "/vehicles/e-rickshaw.png";
  if (name.includes("auto")) return "/vehicles/auto-rickshaw.png";
  if (name.includes("cab") || name.includes("taxi")) return "/vehicles/cab.png";
  return "";
}

function BookingImage({ booking, small = false }) {
  const fallback = fallbackImage(booking);
  const [src, setSrc] = useState(booking.vehicleImage || fallback);
  useEffect(() => setSrc(booking.vehicleImage || fallback), [booking.vehicleImage, fallback]);
  if (!src) return <CarFront className="h-10 w-10 text-tn-blue" aria-hidden="true" />;
  return <img src={src} alt="" className={`${small ? "h-20 w-24" : "h-28 w-36 sm:h-32 sm:w-44"} object-contain`} onError={() => setSrc(fallback && src !== fallback ? fallback : "")} />;
}

function StatusBadge({ status }) {
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ring-1 ${statusTone[status] || "bg-slate-50 text-slate-600 ring-slate-200"}`}>{statusLabels[status] || "Booking status"}</span>;
}

function Locations({ booking }) {
  const pickup = booking.trip.pickupLabel || tripAddress(booking.trip.pickupAddress, booking.trip.pickupLandmark, booking.trip.pickup);
  const drop = booking.trip.dropLabel || tripAddress(booking.trip.dropAddress, booking.trip.dropLandmark, booking.trip.drop);
  return <div className="grid gap-3 rounded-2xl bg-slate-50 p-3 md:grid-cols-[1fr_auto_1fr] md:items-center md:p-4"><a href={mapPinUrl(booking.trip.pickup)} target="_blank" rel="noreferrer" className="flex min-w-0 items-start gap-2 rounded-xl p-2 hover:bg-white"><MapPin className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /><span className="min-w-0"><small className="block font-semibold uppercase tracking-wide text-slate-500">Pickup</small><strong className="block break-words text-tn-blue-deep">{pickup}</strong></span></a><ArrowRight className="hidden text-tn-blue md:block" size={20} /><div className="ml-3 border-l-2 border-dashed border-tn-blue/30 md:hidden" /><a href={mapPinUrl(booking.trip.drop)} target="_blank" rel="noreferrer" className="flex min-w-0 items-start gap-2 rounded-xl p-2 hover:bg-white"><MapPin className="mt-0.5 h-5 w-5 shrink-0 text-red-500" /><span className="min-w-0"><small className="block font-semibold uppercase tracking-wide text-slate-500">Drop</small><strong className="block break-words text-tn-blue-deep">{drop}</strong></span></a></div>;
}

function Timeline({ booking }) {
  return <ol className="grid gap-3 md:grid-cols-4 md:gap-0">{(booking.history || []).map((item, index) => <li key={`${item.createdAt}-${index}`} className="relative flex gap-3 md:block md:pr-4"><span className="relative z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700 ring-4 ring-white"><Check size={15} strokeWidth={3} /></span><span className="absolute left-3 top-7 h-full border-l border-emerald-200 md:left-3 md:top-3 md:h-px md:w-full md:border-l-0 md:border-t" /><span><strong className="block text-sm text-tn-blue-deep">{item.event === "cash" ? "Cash Collected" : statusLabels[item.toStatus] || item.toStatus}</strong><time className="block text-xs text-tn-muted">{new Date(item.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</time>{item.reason && <span className="block text-xs text-red-600">{item.reason}</span>}</span></li>)}</ol>;
}

function BookingCard({ booking, onCancel, working }) {
  const [expanded, setExpanded] = useState(true);
  const [copied, setCopied] = useState(false);
  const reference = transportBookingReference(booking.id);
  async function copyId() { try { await navigator.clipboard.writeText(reference); setCopied(true); window.setTimeout(() => setCopied(false), 1600); } catch (_error) {} }
  return <article className="overflow-hidden rounded-[22px] border border-tn-border bg-white shadow-[0_16px_42px_rgba(13,38,96,0.08)]"><header className="flex flex-wrap items-center justify-between gap-3 border-b border-tn-border/70 p-4 sm:p-5"><div className="flex min-w-0 items-center gap-3"><div className="grid h-24 w-28 shrink-0 place-items-center rounded-2xl bg-tn-blue-tint/50"><BookingImage booking={booking} small /></div><div className="min-w-0"><h2 className="truncate text-lg font-bold text-tn-blue-deep">{booking.trip.vehicleName} Booking</h2><div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-tn-muted"><span className="font-mono font-semibold">{reference}</span><button type="button" onClick={copyId} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-semibold text-tn-blue hover:bg-tn-blue-tint">{copied ? <Check size={13} /> : <Copy size={13} />}{copied ? "Copied" : "Copy ID"}</button></div><p className="mt-1 flex items-center gap-1 text-xs text-tn-muted"><CalendarDays size={13} />{new Date(booking.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p></div></div><div className="flex items-center gap-2"><StatusBadge status={booking.status} /><button type="button" onClick={() => setExpanded((value) => !value)} className="grid h-9 w-9 place-items-center rounded-full border border-tn-border text-tn-blue-deep" aria-label={expanded ? "Collapse booking" : "Expand booking"}><ChevronDown className={`transition ${expanded ? "rotate-180" : ""}`} size={17} /></button></div></header>{expanded && <div className="grid gap-5 p-4 sm:p-5"><Locations booking={booking} /><div className="grid gap-4 lg:grid-cols-2"><section className="rounded-2xl border border-tn-border p-4"><h3 className="mb-3 flex items-center gap-2 font-bold text-tn-blue-deep"><Route size={18} /> Fare Details</h3><FareBreakdown fare={booking.fare} /></section><section className="rounded-2xl border border-tn-border p-4"><h3 className="mb-3 font-bold text-tn-blue-deep">Payment &amp; Driver Details</h3><dl className="grid gap-2 text-sm"><div className="flex justify-between"><dt className="text-tn-muted">Payment method</dt><dd className="font-semibold">Cash</dd></div><div className="flex justify-between"><dt className="text-tn-muted">Payment status</dt><dd className="font-semibold">{booking.cashCollectedAt ? "Cash Collected" : "Cash Pending"}</dd></div></dl>{booking.driver ? <div className="mt-4 rounded-xl bg-slate-50 p-3"><p className="font-bold text-tn-blue-deep">{booking.driver.name}</p>{booking.driver.registrationNumber && <p className="text-sm text-tn-muted">Vehicle No: {booking.driver.registrationNumber}</p>}{booking.driver.mobile && <a className="mt-2 inline-flex items-center gap-2 font-semibold text-tn-blue" href={`tel:${booking.driver.mobile}`}><Phone size={15} /> Call Driver</a>}</div> : <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-tn-muted">Your driver will be assigned shortly.</p>}</section></div><section className="rounded-2xl border border-tn-border p-4"><h3 className="mb-4 font-bold text-tn-blue-deep">Booking Timeline</h3>{booking.history?.length ? <Timeline booking={booking} /> : <p className="text-sm text-tn-muted">Timeline will appear here.</p>}</section>{booking.trip.instructions && <p className="rounded-xl bg-blue-50 p-3 text-sm text-blue-900"><strong>Instructions:</strong> {booking.trip.instructions}</p>}{["requested", "assigned", "confirmed"].includes(booking.status) && <form className="flex flex-wrap items-end gap-3 border-t border-tn-border pt-4" onSubmit={(event) => onCancel(event, booking)}><label className="grid min-w-0 flex-1 gap-1 text-sm font-semibold">Cancellation reason<input className={input} required maxLength={300} name="reason" placeholder="Tell us why you are cancelling" /></label><button type="submit" disabled={Boolean(working)} className="tn-btn tn-btn-outline">{working ? "Cancelling…" : "Cancel booking"}</button></form>}</div>}</article>;
}

export function TransportBookingsRedesign() {
  const [signedIn, setSignedIn] = useState(false);
  const [bookings, setBookings] = useState(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [working, setWorking] = useState("");
  useEffect(() => setSignedIn(Boolean(customerAccount())), []);
  async function load(signal) { const { data } = await transportRequest(`${transportPath}/bookings?page=${page}`, { signal }); if (!signal?.aborted) setBookings(data); }
  useEffect(() => { if (!signedIn) return undefined; const controller = new AbortController(); setError(""); setBookings(null); load(controller.signal).catch((failure) => { if (!controller.signal.aborted) setError(failure.message); }); const timer = setInterval(() => load(controller.signal).catch(() => {}), 15000); return () => { controller.abort(); clearInterval(timer); }; }, [signedIn, page]);
  async function cancel(event, booking) { event.preventDefault(); setWorking(booking.id); setError(""); try { const reason = new FormData(event.currentTarget).get("reason"); const { data } = await transportRequest(`${transportPath}/bookings/${booking.id}/cancel`, { method: "POST", body: { reason } }); setBookings((current) => current.map((item) => item.id === data.id ? data : item)); } catch (failure) { setError(failure.message); } finally { setWorking(""); } }
  if (!signedIn) return <section className="tn-container grid gap-3 py-8"><h1 className="text-3xl font-bold text-tn-blue-deep">My transport bookings</h1><p className="text-sm text-tn-muted">Sign in to view your private transport bookings.</p><Link className={`${button} w-fit`} href="/login?next=/bookings?type=transport">Sign in to continue</Link></section>;
  const latest = bookings?.[0];
  return <main className="min-h-[calc(100vh-72px)] bg-[linear-gradient(180deg,#f7fbff_0%,#ffffff_55%)] py-5 sm:py-8"><div className="tn-container grid gap-5"><section className="relative isolate overflow-hidden rounded-[26px] bg-gradient-to-br from-blue-50 via-white to-cyan-50 px-5 py-6 shadow-[0_18px_45px_rgba(13,38,96,0.1)] sm:min-h-[155px] sm:px-8"><div className="relative z-10 max-w-xl"><div className="mb-2 inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-xs font-bold text-tn-blue-deep"><Route size={15} /> Transport services</div><h1 className="text-2xl font-extrabold text-tn-blue-deep sm:text-3xl">My Transport Bookings</h1><p className="mt-1 text-sm text-tn-muted">View and manage your transport service bookings.</p></div><div className="pointer-events-none absolute -bottom-5 right-3 opacity-90 sm:right-12"><div className="h-28 w-52 rounded-full bg-white/70 blur-xl" /><div className="absolute -bottom-1 right-3"><BookingImage booking={latest || { trip: { vehicleName: "" } }} /></div></div></section><nav className="flex gap-2 rounded-2xl border border-tn-border bg-white p-1.5 shadow-sm" aria-label="Bookings navigation"><Link href="/bookings" className="flex-1 rounded-xl px-4 py-2.5 text-center text-sm font-bold text-tn-muted hover:bg-slate-50">Service Bookings</Link><Link href="/bookings?type=transport" className="flex-1 rounded-xl bg-tn-blue px-4 py-2.5 text-center text-sm font-bold text-white">Transport Bookings</Link></nav>{bookings === null && !error && <div className="grid gap-4" role="status" aria-label="Loading transport bookings"><div className="h-64 animate-pulse rounded-[22px] border border-tn-border bg-white" /><div className="h-64 animate-pulse rounded-[22px] border border-tn-border bg-white" /></div>}{error && <section className="grid justify-items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-8 text-center"><XCircle className="h-9 w-9 text-red-500" /><p role="alert" className="text-sm text-red-700">{error}</p><button type="button" className={button} onClick={() => { setError(""); setPage(1); }}>Retry</button></section>}{bookings?.length === 0 && !error && <section className="grid justify-items-center gap-3 rounded-[22px] border border-tn-border bg-white p-10 text-center shadow-sm"><Route className="h-12 w-12 text-tn-blue" /><h2 className="text-xl font-bold text-tn-blue-deep">No Transport Bookings Yet</h2><p className="text-sm text-tn-muted">Your transport bookings will appear here.</p><Link className={button} href="/transport">Book Transport Now</Link></section>}{bookings?.map((booking) => <BookingCard key={booking.id} booking={booking} onCancel={cancel} working={working === booking.id ? working : ""} />)}{bookings && bookings.length > 0 && <nav className="flex items-center justify-between gap-3 text-sm" aria-label="Transport booking pages"><button type="button" disabled={page === 1} onClick={() => setPage(page - 1)} className="tn-btn tn-btn-outline disabled:opacity-50">Previous</button><span className="font-semibold text-tn-muted">Page {page}</span><button type="button" disabled={bookings.length < 25} onClick={() => setPage(page + 1)} className="tn-btn tn-btn-outline disabled:opacity-50">Next</button></nav>}</div></main>;
}
