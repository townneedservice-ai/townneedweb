import { apiJson } from "@/lib/api";

export const transportPath = "/api/v1/transport";
export const adminTransportPath = "/api/v1/admin/transport";

export function transportVehicleLabel(value) {
  return String(value || "").trim().toLowerCase() === "loading auto" ? "Loading" : value;
}

export async function transportRequest(path, { body, method, signal } = {}) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  return apiJson(path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal });
}

export function fareAmount(minor, currency = "INR") {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(minor / 100);
}

export function tripAddress(address, landmark, point) {
  return [address, landmark].filter(Boolean).join(", ") || point.map((value) => value.toFixed(6)).reverse().join(", ");
}

export function mapPinUrl([longitude, latitude]) {
  return "https://www.google.com/maps/search/?" + new URLSearchParams({ api: "1", query: `${latitude},${longitude}` });
}

// Customer-facing reference; the UUID remains the private API/database ID.
export function transportBookingReference(id) {
  const digits = String(id || "").replace(/\D/g, "");
  return `#TN-${digits.slice(-5).padStart(5, "0")}`;
}

export const statusLabels = {
  requested: "Booking Requested", assigned: "Driver Assigned", confirmed: "Booking Confirmed",
  picked_up: "Ride Started", completed: "Completed", cancelled: "Cancelled",
};

export function whatsappMessageLink(rawNumber, message) {
  const digits = String(rawNumber || "").replace(/\D/g, "");
  const number = digits.length === 10 ? "91" + digits : digits;
  if (!/^[1-9]\d{7,14}$/.test(number)) return null;
  return { message, url: `https://wa.me/${number}?text=${encodeURIComponent(message)}` };
}

export function transportWhatsAppMessage(booking, assignment = {}) {
  const { trip, fare } = booking;
  const driverName = String(assignment.vendorName || assignment.name || "Assigned driver").trim();
  const location = (kind) => {
    const label = trip[`${kind}Label`];
    const address = trip[`${kind}Address`];
    const landmark = trip[`${kind}Landmark`];
    const point = trip[kind];
    return [...new Set([label, address, landmark].filter(Boolean)), Array.isArray(point) && point.length === 2 ? mapPinUrl(point) : null].filter(Boolean);
  };
  const rideFare = fare.rideFareSubtotalMinor ?? fare.totalMinor;
  const optionalCharges = [
    fare.platformFeeMinor ? `Platform Fee: ${fareAmount(fare.platformFeeMinor, fare.currency)}` : null,
    fare.taxMinor ? `${fare.taxName || "Tax"}: ${fareAmount(fare.taxMinor, fare.currency)}` : null,
  ].filter(Boolean);
  const instructions = trip.instructions ? [`Additional Instructions: ${trip.instructions}`] : [];

  return [
    "🚖 *TOWNNEED TRANSPORT*",
    "_Your Home. Our Service._",
    "━━━━━━━━━━━━━━━━━━━━",
    "🟢 *New Ride Assigned*",
    `Hello ${driverName}, a new ride has been assigned to you.`,
    "",
    `*Booking ID:* ${transportBookingReference(booking.id)}`,
    "━━━━━━━━━━━━━━━━━━━━",
    "👤 *Customer Details*",
    `Name: ${booking.customerName || "Customer"}`,
    `Mobile: ${booking.customerMobile || "Not available"}`,
    "━━━━━━━━━━━━━━━━━━━━",
    "📍 *Pickup Location*",
    ...location("pickup"),
    "",
    "🏁 *Drop Location*",
    ...location("drop"),
    "━━━━━━━━━━━━━━━━━━━━",
    "🚘 *Ride Details*",
    `Vehicle: ${trip.vehicleName || "Transport vehicle"}`,
    `Distance: ${(Number(trip.distanceMetres || 0) / 1000).toFixed(2)} km`,
    `Estimated Time: ${Math.ceil(Number(trip.durationSeconds || 0) / 60)} min`,
    ...(trip.loading ? [`Loading: ${trip.loading.type || "Goods"}, ${trip.loading.weightKg || 0} kg, helper ${trip.loading.helper ? "required" : "not required"}.`] : []),
    "━━━━━━━━━━━━━━━━━━━━",
    "💰 *Payment Details*",
    `Ride Fare: ${fareAmount(rideFare, fare.currency)}`,
    ...optionalCharges,
    `*Total Cash to Collect: ${fareAmount(fare.totalMinor, fare.currency)}*`,
    "Payment Method: Cash",
    "━━━━━━━━━━━━━━━━━━━━",
    "⚠️ *Important Instructions*",
    "Please call the customer and confirm the pickup location before proceeding.",
    ...instructions,
    "",
    "Thank you for partnering with *TownNeed.*",
    "🤝 _Have a safe ride!_",
  ].join("\n");
}

export function whatsappLink(booking, assignment) {
  return whatsappMessageLink(assignment.whatsapp, transportWhatsAppMessage(booking, assignment));
}
