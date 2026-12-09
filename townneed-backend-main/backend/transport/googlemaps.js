const { isCoordinate } = require("./service-area");

class GoogleMapsRequestError extends Error {
  constructor(message, status = 503) {
    super(message);
    this.status = status;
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
      const message = payload?.error?.message || "Google Maps request failed.";
      throw new GoogleMapsRequestError(message, response.status === 429 ? 503 : 503);
    }
    return payload;
  }

  function headers(extra = {}) {
    return { "Content-Type": "application/json", "X-Goog-Api-Key": apiKey, ...extra };
  }

  return {
    async autocomplete(text, bounds, sessionToken) {
      const payload = await request("https://places.googleapis.com/v1/places:autocomplete", {
        method: "POST", headers: headers({ "X-Goog-FieldMask": "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat.mainText.text" }),
        body: JSON.stringify({ input: text, sessionToken, includedRegionCodes: ["in"], locationBias: { rectangle: { low: { latitude: bounds.south, longitude: bounds.west }, high: { latitude: bounds.north, longitude: bounds.east } } } }),
      });
      return (payload.suggestions || []).flatMap(({ placePrediction }) => {
        const prediction = placePrediction;
        if (!prediction?.placeId || !prediction.text?.text) return [];
        return [{ placeId: prediction.placeId, name: prediction.structuredFormat?.mainText?.text || prediction.text.text, address: prediction.text.text }];
      }).slice(0, 5);
    },
    async details(placeId, sessionToken) {
      const payload = await request(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
        headers: headers({ "X-Goog-FieldMask": "id,displayName,formattedAddress,location", ...(sessionToken ? { "X-Goog-Session-Token": sessionToken } : {}) }),
      });
      const coordinates = [payload.location?.longitude, payload.location?.latitude];
      if (!isCoordinate(coordinates)) throw new GoogleMapsRequestError("Google Maps returned an invalid location.", 422);
      return { coordinates, name: payload.displayName?.text || payload.formattedAddress, address: payload.formattedAddress || payload.displayName?.text };
    },
    async reverse([longitude, latitude]) {
      const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
      url.searchParams.set("latlng", `${latitude},${longitude}`);
      url.searchParams.set("key", apiKey);
      const payload = await request(url);
      return payload.results?.[0]?.formatted_address || null;
    },
    async route(pickup, drop) {
      const payload = await request("https://routes.googleapis.com/directions/v2:computeRoutes", {
        method: "POST",
        headers: headers({ "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline" }),
        body: JSON.stringify({ origin: { location: { latLng: { latitude: pickup[1], longitude: pickup[0] } } }, destination: { location: { latLng: { latitude: drop[1], longitude: drop[0] } } }, travelMode: "DRIVE", routingPreference: "TRAFFIC_AWARE" }),
      });
      const route = payload.routes?.[0];
      const distanceMetres = Number(route?.distanceMeters);
      const durationSeconds = Number.parseFloat(String(route?.duration || "").replace("s", ""));
      const coordinates = decodePolyline(route?.polyline?.encodedPolyline || "");
      if (!coordinates.length || !Number.isFinite(distanceMetres) || distanceMetres < 1 || !Number.isFinite(durationSeconds) || durationSeconds < 1) {
        throw new GoogleMapsRequestError("Could not find a road route. Adjust the pickup or drop pin and try again.", 422);
      }
      return { geometry: { type: "LineString", coordinates }, distanceMetres: Math.round(distanceMetres), durationSeconds: Math.round(durationSeconds) };
    },
  };
}

module.exports = { createGoogleMapsProvider, GoogleMapsRequestError };
