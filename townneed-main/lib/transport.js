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

export function whatsappLink(booking, assignment) {
  const { trip, fare } = booking;
  const loading = trip.loading;
  const lines = [
    `TownNeed transport booking ${transportBookingReference(booking.id)}`,
    `Customer: ${booking.customerName} (${booking.customerMobile})`,
    `Pickup: ${trip.pickupLabel || tripAddress(trip.pickupAddress, trip.pickupLandmark, trip.pickup)}`,
    mapPinUrl(trip.pickup),
    `Drop: ${trip.dropLabel || tripAddress(trip.dropAddress, trip.dropLandmark, trip.drop)}`,
    mapPinUrl(trip.drop),
    `Vehicle: ${trip.vehicleName}`,
    `Road distance: ${(trip.distanceMetres / 1000).toFixed(2)} km`,
    `Estimated duration: ${Math.ceil(trip.durationSeconds / 60)} min`,
    `Ride fare: ${fareAmount(fare.rideFareSubtotalMinor ?? fare.totalMinor, fare.currency)}`,
    ...(fare.platformFeeMinor ? [`Platform fee: ${fareAmount(fare.platformFeeMinor, fare.currency)}`] : []),
    ...(fare.taxMinor ? [`${fare.taxName || "Tax"}: ${fareAmount(fare.taxMinor, fare.currency)}`] : []),
    `Confirmed fare: ${fareAmount(fare.totalMinor, fare.currency)}`,
    "Payment: Cash",
    ...(loading ? [`Loading: ${loading.type}, ${loading.weightKg} kg, helper ${loading.helper ? "required" : "not required"}. ${loading.description}`] : []),
    `Additional instructions: ${trip.instructions || "None"}`,
    "Please call the customer and confirm the booking and pickup location before proceeding to the pickup point.",
  ];
  return whatsappMessageLink(assignment.whatsapp, lines.join("\n"));
}
