const { isCoordinate } = require("./service-area");

class TransportRequestError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const routeUnavailable = "Could not find a road route. Adjust the pickup or drop pin and try again.";

function createOpenRouteService({ apiKey, baseUrl, routingProfile }, fetchProvider = fetch) {
  async function request(path, { params, body } = {}) {
    if (!apiKey) throw new TransportRequestError("Map search and routing are temporarily unavailable.", 503);
    const url = new URL(baseUrl.replace(/\/+$/, "") + path);
    if (params) url.search = new URLSearchParams(params);
    let response;
    try {
      response = await fetchProvider(url, {
        headers: { Authorization: apiKey, ...(body ? { "Content-Type": "application/json" } : {}) },
        method: body ? "POST" : "GET",
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(4500),
        redirect: "error",
      });
    } catch {
      throw new TransportRequestError("Map service did not respond. Please try again.", 503);
    }
    if (response.status === 429) {
      throw new TransportRequestError("The map service is busy. Please try again shortly.", 503);
    }
    if (response.status === 404 && body) throw new TransportRequestError(routeUnavailable, 422);
    if (!response.ok) throw new TransportRequestError("Map service is temporarily unavailable.", 503);
    try {
      return await response.json();
    } catch {
      throw new TransportRequestError("Map service returned an unreadable result. Please try again.", 503);
    }
  }

  function locations(result) {
    return (result.features ?? []).flatMap(({ geometry, properties }) =>
      isCoordinate(geometry?.coordinates) && typeof properties?.label === "string"
        ? [{ coordinates: geometry.coordinates, address: properties.label }]
        : [],
    );
  }

  return {
    async search(text, bounds) {
      return locations(await request("/geocode/search", {
        params: {
          text, size: 8,
          "boundary.rect.min_lon": bounds.west, "boundary.rect.min_lat": bounds.south,
          "boundary.rect.max_lon": bounds.east, "boundary.rect.max_lat": bounds.north,
        },
      }));
    },
    async reverse([longitude, latitude]) {
      return locations(await request("/geocode/reverse", {
        params: { "point.lon": longitude, "point.lat": latitude, size: 1 },
      }))[0]?.address ?? null;
    },
    async route(pickup, drop) {
      const result = await request(`/v2/directions/${encodeURIComponent(routingProfile)}/geojson`, {
        body: { coordinates: [pickup, drop], instructions: false },
      });
      const { geometry, properties } = result.features?.[0] ?? {};
      const { distance, duration } = properties?.summary ?? {};
      if (geometry?.type !== "LineString" || !Array.isArray(geometry.coordinates) ||
          geometry.coordinates.length < 2 || !geometry.coordinates.every(isCoordinate) ||
          !Number.isFinite(distance) || Math.round(distance) < 1 ||
          !Number.isFinite(duration) || Math.round(duration) < 1) {
        throw new TransportRequestError(routeUnavailable, 422);
      }
      return { geometry, distanceMetres: Math.round(distance), durationSeconds: Math.round(duration) };
    },
  };
}

module.exports = { createOpenRouteService, TransportRequestError };
