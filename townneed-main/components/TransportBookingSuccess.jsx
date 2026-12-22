"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CheckCircle2, Circle, MapPin, Package, Phone, Users } from "lucide-react";
import { fareAmount, statusLabels, transportBookingReference, transportRequest, transportVehicleLabel, tripAddress } from "@/lib/transport";
import { FareBreakdown, VehicleImage } from "@/components/TransportCustomer";

const steps = [
  ["requested", "Booking Requested"], ["assigned", "Driver Assigned"], ["confirmed", "Booking Confirmed"],
  ["picked_up", "Ride Started"], ["completed", "Completed"],
];

function statusIndex(status) {
  const index = steps.findIndex(([key]) => key === status);
  return index < 0 ? 0 : index;
}

export default function TransportBookingSuccess({ bookingId }) {
  const router = useRouter();
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    transportRequest(`/api/v1/transport/bookings/${encodeURIComponent(bookingId)}`, { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setBooking(data); })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.status === 401 || failure.status === 403 ? "Please sign in with the account that created this booking." : failure.message); });
    return () => controller.abort();
  }, [bookingId]);

  if (error) return <main className="tn-container grid min-h-[calc(100vh-160px)] place-items-center py-10"><section className="grid max-w-md gap-4 rounded-2xl border border-red-200 bg-white p-6 text-center"><h1 className="text-xl font-bold text-tn-blue-deep">Booking details unavailable</h1><p className="text-sm text-red-700">{error}</p><Link className="tn-btn tn-btn-primary mx-auto" href="/bookings?type=transport">My Bookings</Link></section></main>;
  if (!booking) return <main className="tn-container grid min-h-[calc(100vh-160px)] place-items-center py-10"><p role="status" className="text-sm text-tn-muted">Loading booking confirmation…</p></main>;

  const trip = booking.trip;
  const vehicle = { name: trip.vehicleName, image: trip.vehicleImage, requiresGoods: Boolean(trip.loading), passengerCapacity: trip.passengers, loadingCapacityKg: trip.loading?.weightKg };
  const current = statusIndex(booking.status);
  const cancelled = booking.status === "cancelled";

  return <main className="min-h-[calc(100vh-160px)] bg-[linear-gradient(180deg,#f7faf8_0%,#ffffff_100%)] py-8"><div className="tn-container grid max-w-3xl gap-5">
    <section className="grid justify-items-center gap-2 rounded-2xl border border-tn-green/30 bg-white p-6 text-center shadow-sm"><span className="grid h-14 w-14 place-items-center rounded-full bg-tn-green/10"><CheckCircle2 className="h-8 w-8 text-tn-green-deep" /></span><h1 className="text-2xl font-bold text-tn-blue-deep">Booking Successful!</h1><p className="text-sm text-tn-muted">Your booking request has been received. We will assign a driver shortly.</p><span className={`rounded-full px-3 py-1 text-xs font-semibold ${cancelled ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`}>{cancelled ? "Booking Cancelled" : booking.status === "requested" ? "Awaiting Driver Assignment" : statusLabels[booking.status]}</span></section>
    <section className="grid gap-4 rounded-2xl border border-tn-border bg-white p-5"><div className="flex flex-wrap items-center justify-between gap-2 border-b border-tn-border pb-4"><span className="text-sm font-semibold text-tn-muted">Booking ID</span><strong className="font-mono text-tn-blue-deep">{transportBookingReference(booking.id)}</strong></div><div className="flex items-center gap-3"><span className="grid h-16 w-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-slate-100"><VehicleImage vehicle={vehicle} /></span><div><h2 className="font-bold text-tn-blue-deep">{transportVehicleLabel(trip.vehicleName)}</h2><p className="flex items-center gap-1 text-sm text-tn-muted">{trip.loading ? <Package className="h-4 w-4" /> : <Users className="h-4 w-4" />}{trip.loading ? `${trip.loading.weightKg} kg loading` : `${trip.passengers || "—"} passenger(s)`}</p><p className="text-sm text-tn-muted">{(trip.distanceMetres / 1000).toFixed(2)} km · {Math.ceil(trip.durationSeconds / 60)} min</p></div></div><div className="grid gap-3 border-t border-tn-border pt-4 text-sm"><p className="flex gap-2"><MapPin className="h-4 w-4 shrink-0 text-tn-green-deep" /><span><strong>Pickup location</strong><br />{trip.pickupLabel || tripAddress(trip.pickupAddress, trip.pickupLandmark, trip.pickup)}</span></p><p className="flex gap-2"><MapPin className="h-4 w-4 shrink-0 text-red-600" /><span><strong>Drop location</strong><br />{trip.dropLabel || tripAddress(trip.dropAddress, trip.dropLandmark, trip.drop)}</span></p></div></section>
    {booking.driver ? <section className="grid gap-2 rounded-2xl border border-tn-blue/20 bg-tn-blue/5 p-5"><h2 className="font-bold text-tn-blue-deep">Your driver</h2><div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><p className="truncate font-bold text-tn-blue-deep">{booking.driver.name}</p><p className="text-sm text-tn-muted">{booking.driver.registrationNumber || "Driver assigned"}</p></div>{booking.driver.mobile ? <a className="tn-btn tn-btn-primary inline-flex shrink-0 items-center gap-1.5 px-3 py-2 text-sm" href={`tel:${booking.driver.mobile}`}><Phone className="h-4 w-4" />{booking.driver.mobile}</a> : null}</div></section> : null}
    <section className="grid gap-2 rounded-2xl border border-tn-border bg-white p-5"><h2 className="font-bold text-tn-blue-deep">Payment summary</h2><FareBreakdown fare={booking.fare} /><p className="text-sm text-tn-muted">Payment method: Cash</p></section>
    <section className="grid gap-3 rounded-2xl border border-tn-border bg-white p-5"><h2 className="font-bold text-tn-blue-deep">Booking status</h2>{cancelled ? <p className="text-sm font-semibold text-red-700">Booking Cancelled</p> : <ol className="grid gap-3">{steps.map(([key, label], index) => <li key={key} className={`flex items-center gap-2 text-sm ${index <= current ? "font-semibold text-tn-blue-deep" : "text-tn-muted"}`}>{index <= current ? <CheckCircle2 className="h-4 w-4 text-tn-green-deep" /> : <Circle className="h-4 w-4" />}{label}{key === "assigned" && index > current ? " · Pending" : ""}</li>)}</ol>}</section>
    <div className="grid gap-2 sm:grid-cols-2"><Link className="tn-btn tn-btn-primary justify-center" href={`/bookings?type=transport&bookingId=${encodeURIComponent(booking.id)}`}>View My Booking</Link><Link className="tn-btn tn-btn-outline justify-center" href="/bookings?type=transport">My Bookings</Link><Link className="tn-btn tn-btn-outline justify-center" href="/">Back to Home</Link><button type="button" className="tn-btn tn-btn-outline" onClick={() => router.replace("/transport")}>Book Another Ride</button></div>
  </div></main>;
}
