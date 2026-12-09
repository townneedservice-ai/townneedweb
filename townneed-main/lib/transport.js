import { apiJson } from "@/lib/api";
import { CUSTOMER_AUTH_STORAGE_KEY, decodeJwtPayload, readStoredAuthToken } from "@/lib/session";

export const transportPath = "/api/v1/transport";
export const adminTransportPath = "/api/v1/admin/transport";
const sessionKey = "townneed-transport-session";

export function transportSession() {
  if (typeof window === "undefined") return "";
  const token = window.sessionStorage.getItem(sessionKey) || "";
  const account = decodeJwtPayload(readStoredAuthToken(CUSTOMER_AUTH_STORAGE_KEY));
  const verification = decodeJwtPayload(token);
  const now = Date.now() / 1000;
  return account?.exp > now && verification?.exp > now &&
    verification.type === "transport-customer" && account.userId === verification.userId ? token : "";
}

export function forgetTransportSession() {
  window.sessionStorage.removeItem(sessionKey);
}

export async function verifyTransportCode(code) {
  const { data } = await transportRequest(transportPath + "/verification", { method: "POST", body: { code } });
  window.sessionStorage.setItem(sessionKey, data.token);
}

export async function transportRequest(path, { body, method, verified = false, signal } = {}) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (verified) headers["X-TownNeed-Transport-Session"] = transportSession();
  return apiJson(path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal });
}

export function fareAmount(minor, currency = "INR") {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(minor / 100);
}

export function tripAddress(address, landmark, point) {
  return [address, landmark].filter(Boolean).join(", ") || point.map((value) => value.toFixed(6)).reverse().join(", ");
}

export function mapPinUrl([longitude, latitude]) {
  return `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`;
}

export const statusLabels = {
  requested: "Requested", assigned: "Driver Assigned", confirmed: "Driver Confirmed",
  picked_up: "Picked Up", completed: "Completed", cancelled: "Cancelled",
};

export function whatsappLink(booking, assignment) {
  const digits = String(assignment.whatsapp || "").replace(/\D/g, "");
  const number = digits.length === 10 ? "91" + digits : digits;
  if (!/^[1-9]\d{7,14}$/.test(number)) return null;
  const { trip, fare } = booking;
  const loading = trip.loading;
  const lines = [
    `TownNeed transport booking ${booking.id}`,
    `Customer: ${booking.customerName} (${booking.customerMobile})`,
    `Pickup: ${tripAddress(trip.pickupAddress, trip.pickupLandmark, trip.pickup)}`,
    mapPinUrl(trip.pickup),
    `Drop: ${tripAddress(trip.dropAddress, trip.dropLandmark, trip.drop)}`,
    mapPinUrl(trip.drop),
    `Vehicle: ${trip.vehicleName}`,
    `Road distance: ${(trip.distanceMetres / 1000).toFixed(2)} km`,
    `Estimated duration: ${Math.ceil(trip.durationSeconds / 60)} min`,
    `Confirmed fare: ${fareAmount(fare.totalMinor, fare.currency)}`,
    "Payment: Cash",
    ...(loading ? [`Loading: ${loading.type}, ${loading.weightKg} kg, helper ${loading.helper ? "required" : "not required"}. ${loading.description}`] : []),
    `Additional instructions: ${trip.instructions || "None"}`,
    "Please confirm your availability with TownNeed.",
  ];
  const message = lines.join("\n");
  return { message, url: `https://wa.me/${number}?text=${encodeURIComponent(message)}` };
}
