const { isCoordinate } = require("./service-area");
const { TransportRequestError } = require("./transport-error");

class GoogleMapsRequestError extends TransportRequestError {
  constructor(message, status = 503) {
    super(message, status);
  }
}

function decodePolyline(encoded) {
  const points = [];
  let index = 0;
  let latitude = 0;
  let longitude = 0;
  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let byte;
    do { byte = encoded.charCodeAt(index++) - 63; result |= (byte & 0x1f) << shift; shift += 5; } while (byte >= 0x20);
    latitude += (result & 1) ? ~(result >> 1) : result >> 1;
    result = 0;
    shift = 0;
    do { byte = encoded.charCodeAt(index++) - 63; result |= (byte & 0x1f) << shift; shift += 5; } while (byte >= 0x20);
    longitude += (result & 1) ? ~(result >> 1) : result >> 1;
    points.push([longitude / 1e5, latitude / 1e5]);
  }
  return points;
}

function createGoogleMapsProvider({ apiKey, fetchProvider = fetch } = {}) {
  async function request(url, options = {}) {
    if (!apiKey) throw new GoogleMapsRequestError("Google Maps is not configured for this environment.");
    let response;
    try {
      response = await fetchProvider(url, { ...options, signal: AbortSignal.timeout(5000) });
    } catch {
      throw new GoogleMapsRequestError("Google Maps did not respond. Please try again.");
    }
    let payload = null;
    try { payload = await response.json(); } catch { throw new GoogleMapsRequestError("Google Maps returned an unreadable response."); }
    if (!response.ok) {
      throw new GoogleMapsRequestError(response.status === 429
        ? "Google Maps quota is temporarily unavailable."
        : "Google Maps request failed. Please try again.");
    }
    return payload;
  }

  function headers(extra = {}) {
    return { "Content-Type": "application/json", "X-Goog-Api-Key": apiKey, ...extra };
  }

  return {
    name: "google",
    async autocomplete(text, bounds, sessionToken) {
      const latSpan = Math.abs(Number(bounds.north) - Number(bounds.south));
      const lonSpan = Math.abs(Number(bounds.east) - Number(bounds.west));
      const radius = Math.max(5000, Math.min(50000, Math.sqrt(latSpan ** 2 + lonSpan ** 2) * 111000 / 2));
      const payload = await request("https://places.googleapis.com/v1/places:autocomplete", {
        method: "POST", headers: headers({ "X-Goog-FieldMask": "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat.mainText.text" }),
        body: JSON.stringify({ input: text, sessionToken, includedRegionCodes: ["in"], locationBias: { circle: { center: { latitude: bounds.centerLat, longitude: bounds.centerLon }, radius } } }),
      });
      return (payload.suggestions || []).flatMap(({ placePrediction }) => {
        const prediction = placePrediction;
        if (!prediction?.placeId || !prediction.text?.text) return [];
        return [{ placeId: prediction.placeId, name: prediction.structuredFormat?.mainText?.text || prediction.text.text, address: prediction.text.text }];
      }).slice(0, 5);
    },
    async details(placeId, sessionToken) {
      const url = new URL(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`);
      if (sessionToken) url.searchParams.set("sessionToken", sessionToken);
      const payload = await request(url, { headers: headers({ "X-Goog-FieldMask": "displayName,formattedAddress,location,googleMapsUri" }) });
      const coordinates = [payload.location?.longitude, payload.location?.latitude];
      if (!isCoordinate(coordinates)) throw new GoogleMapsRequestError("Google Maps returned an invalid location.", 422);
      return {
        coordinates,
        name: payload.displayName?.text || "",
        address: payload.formattedAddress || "",
        mapsUrl: payload.googleMapsUri || "",
      };
    },
    async reverse([longitude, latitude]) {
      const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
      url.searchParams.set("latlng", `${latitude},${longitude}`);
      url.searchParams.set("key", apiKey);
      const payload = await request(url);
      if (payload.status === "ZERO_RESULTS") return null;
      if (payload.status !== "OK") throw new GoogleMapsRequestError("Google address lookup is temporarily unavailable.");
      return payload.results?.[0]?.formatted_address || null;
    },
    async route(pickup, drop) {
      const payload = await request("https://routes.googleapis.com/directions/v2:computeRoutes", {
        method: "POST",
        headers: headers({ "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline" }),
        body: JSON.stringify({ origin: { location: { latLng: { latitude: pickup[1], longitude: pickup[0] } } }, destination: { location: { latLng: { latitude: drop[1], longitude: drop[0] } } }, travelMode: "DRIVE", routingPreference: "TRAFFIC_UNAWARE" }),
      });
      const route = payload.routes?.[0];
      const distanceMetres = Number(route?.distanceMeters);
      const durationSeconds = Number.parseFloat(String(route?.duration || "").replace("s", ""));
      const coordinates = decodePolyline(route?.polyline?.encodedPolyline || "");
      if (coordinates.length < 2 || !coordinates.every(isCoordinate) || !Number.isFinite(distanceMetres) || distanceMetres < 1 || !Number.isFinite(durationSeconds) || durationSeconds < 1) {
        throw new GoogleMapsRequestError("Could not find a road route. Adjust the pickup or drop pin and try again.", 422);
      }
      // Google already returns distance in integer metres. Keep the duration's
      // original numeric precision for fare/booking snapshots; the UI rounds
      // only when it renders minutes.
      return { geometry: { type: "LineString", coordinates }, encodedPolyline: route.polyline.encodedPolyline, distanceMetres, durationSeconds };
    },
  };
}

module.exports = { createGoogleMapsProvider, GoogleMapsRequestError };
