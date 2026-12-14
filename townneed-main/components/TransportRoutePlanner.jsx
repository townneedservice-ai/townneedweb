"use client";

import dynamic from "next/dynamic";
import { TransportCheckout } from "./TransportCustomer";
import { memo, useEffect, useRef, useState } from "react";
import { apiJson } from "@/lib/api";
import { readServiceCity, SERVICE_CITY_CHANGED } from "@/lib/service-city";
import { loadGoogleMapsApi } from "./useGoogleMap";

const base = "/api/v1/transport";
const GoogleTransportMap = dynamic(() => import("./GoogleTransportMap"), { ssr: false, loading: () => <div className="h-[340px] rounded-2xl bg-slate-100 lg:h-[550px]" role="status">Loading Google map</div> });
const inputClass = "w-full min-w-0 rounded-xl border border-tn-border bg-white px-3 py-2.5";
const empty = { coordinates: null, address: "", landmark: "", query: "", results: [], status: "", confirmed: false, accuracy: null };

function getLocation(path, params, signal) {
  return apiJson(`${base}${path}?${new URLSearchParams(params)}`, { signal });
}

async function browserAutocomplete(text, sessionToken, bounds) {
  const maps = await loadGoogleMapsApi();
  const { AutocompleteSuggestion, AutocompleteSessionToken } = await maps.importLibrary("places");
  // The browser API requires its own session-token object. The backend token
  // is intentionally not reused because it is a string UUID.
  const token = new AutocompleteSessionToken();
  const request = { input: text, includedRegionCodes: ["in"], sessionToken: token };
  if (bounds) {
    request.locationBias = {
      center: { lat: Number(bounds.centerLat), lng: Number(bounds.centerLon) },
      radius: 15000,
    };
  }
  const response = await AutocompleteSuggestion.fetchAutocompleteSuggestions(request);
  return (response.suggestions || []).map(({ placePrediction }) => ({
    placeId: placePrediction?.placeId,
    name: placePrediction?.structuredFormat?.mainText?.text || placePrediction?.text?.text || "",
    address: placePrediction?.text?.text || "",
  })).filter((place) => place.placeId && place.name);
}

async function browserPlaceDetails(placeId) {
  const maps = await loadGoogleMapsApi();
  const { Place } = await maps.importLibrary("places");
  const place = new Place({ id: placeId });
  await place.fetchFields({ fields: ["displayName", "formattedAddress", "location", "googleMapsURI"] });
  if (!place.location) throw new Error("Google Maps returned an invalid location.");
  return {
    coordinates: [place.location.lng(), place.location.lat()],
    name: place.displayName || "",
    address: place.formattedAddress || "",
    mapsUrl: place.googleMapsURI || "",
  };
}

const PlaceFields = memo(function PlaceFields({ name, place, setQuery, setLandmark, onChoose, onPin, onConfirm, pinActive, disabled, confirming }) {
  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-2">
      <legend className="mb-2 font-semibold text-tn-blue-deep">{name}</legend>
      <div className="flex gap-2">
        <input className={inputClass} aria-label={`${name} address search`} value={place.query}
          onChange={(event) => setQuery(event.target.value)} placeholder="Search address or choose a pin" maxLength={120} />
      </div>
      {place.status && !(place.coordinates && place.status.includes("Google Maps did not respond")) && <p role="status" className={`text-sm ${place.status.includes("accuracy") ? "text-amber-700" : "text-tn-muted"}`}>{place.status}</p>}
      {place.results.length > 0 && (
        <ul className="divide-y divide-tn-border rounded-lg border border-tn-border bg-white shadow-sm">
          {place.results.map((result, index) => (
            <li key={index}><button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-tn-blue-tint"
              onClick={() => onChoose(result)}><strong className="block text-tn-blue-deep">{result.name || result.address}</strong>{result.address && result.address !== (result.name || result.address) && <span className="block text-xs text-tn-muted">{result.address}</span>}</button></li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-pressed={pinActive} onClick={onPin}
          className={`tn-btn ${pinActive ? "tn-btn-primary" : "tn-btn-outline"}`}>{pinActive ? `Adjust ${name.toLowerCase()} on map` : `Choose ${name.toLowerCase()} on map`}</button>
        {pinActive && place.coordinates && <span className="text-sm font-medium text-tn-blue-deep">Click the map or drag this pin to adjust</span>}
        {place.coordinates && <span className="min-w-0 break-words text-sm text-tn-muted">{place.address ? `Map address: ${place.address}` : "Exact location selected on map"}</span>}
      </div>
      {place.coordinates && !place.confirmed && <div className="grid gap-2 rounded-xl border border-tn-blue/20 bg-tn-blue/5 p-3 text-sm"><p className="text-tn-blue-deep">Move the {name.toLowerCase()} pin to the exact house, gate, shop, or road entrance, then confirm it.</p><button type="button" className="tn-btn tn-btn-primary w-fit" onClick={onConfirm} disabled={confirming}>{confirming ? "Confirming location…" : `Confirm ${name} Location`}</button></div>}
      {place.confirmed && <p role="status" className="text-sm font-semibold text-tn-green-deep">{name} location confirmed.</p>}
      <input className={inputClass} aria-label={`${name} landmark`} value={place.landmark}
        onChange={(event) => setLandmark(event.target.value)} placeholder="Landmark (optional)" maxLength={200} />
    </fieldset>
  );
});

export function TransportRoutePlanner({ preferredSubcategory = "" }) {
  const [cities, setCities] = useState([]);
  const [cityKey, setCityKey] = useState("");
  const [bounds, setBounds] = useState(null);
  const [places, setPlaces] = useState({ pickup: empty, drop: empty });
  const [activePin, setActivePin] = useState("pickup");
  const [route, setRoute] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [routeRevision, setRouteRevision] = useState(0);
  const [routeFailed, setRouteFailed] = useState(false);
  const [confirming, setConfirming] = useState({ pickup: false, drop: false });
  const placeRequests = useRef({});
  const searchTimers = useRef({});
  const searchSequence = useRef({ pickup: 0, drop: 0 });
  const lastSearch = useRef({});
  const placeSessions = useRef({ pickup: null, drop: null });
  const routeRequest = useRef(null);
  const currentCity = useRef("");

  function resetCity(key) {
    currentCity.current = key;
    routeRequest.current?.abort();
    Object.values(placeRequests.current).forEach((request) => request.abort());
    Object.values(searchTimers.current).forEach((timer) => clearTimeout(timer));
    searchSequence.current = { pickup: searchSequence.current.pickup + 1, drop: searchSequence.current.drop + 1 };
    setCityKey(key);
    setBounds(null);
    placeSessions.current = { pickup: null, drop: null };
    setPlaces({ pickup: empty, drop: empty });
    setActivePin("pickup");
    setRoute(null);
    setLoading(false);
    setRouteFailed(false);
    setError("");
  }

  useEffect(() => {
    const controller = new AbortController();
    getLocation("/cities", {}, controller.signal).then(({ data }) => {
      setCities(data);
      const saved = readServiceCity(document.cookie).toLowerCase();
      resetCity(data.find((city) => city.name.toLowerCase() === saved)?.key ?? (data.length === 1 ? data[0].key : ""));
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    function followSiteCity(event) {
      const selected = cities.find((city) => city.name === event.detail)?.key ?? "";
      if (selected !== currentCity.current) resetCity(selected);
    }
    window.addEventListener(SERVICE_CITY_CHANGED, followSiteCity);
    return () => window.removeEventListener(SERVICE_CITY_CHANGED, followSiteCity);
  }, [cities]);

  useEffect(() => {
    if (!cityKey) return undefined;
    const controller = new AbortController();
    getLocation("/service-area", { cityKey }, controller.signal).then(({ data }) => {
      if (controller.signal.aborted) return;
      setBounds(data.bounds);
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [cityKey]);

  useEffect(() => () => {
    routeRequest.current?.abort();
    Object.values(placeRequests.current).forEach((request) => request.abort());
    Object.values(searchTimers.current).forEach((timer) => clearTimeout(timer));
  }, []);

  function updatePlace(kind, values) {
    setPlaces((previous) => ({ ...previous, [kind]: { ...previous[kind], ...values } }));
  }

  function invalidateRoute() {
    routeRequest.current?.abort();
    setRoute(null);
    setLoading(false);
    setRouteFailed(false);
    setError("");
  }

  function startPlaceRequest(kind) {
    placeRequests.current[kind]?.abort();
    const controller = new AbortController();
    placeRequests.current[kind] = controller;
    return controller;
  }

  async function pin(kind, coordinates, address = "", name = "") {
    if (!currentCity.current) return;
    invalidateRoute();
    clearTimeout(searchTimers.current[kind]);
    searchSequence.current[kind] += 1;
    updatePlace(kind, {
      coordinates, address, query: name || address, results: [], status: "", confirmed: false,
    });
    if (kind === "pickup" && !places.drop.coordinates) setActivePin("drop");
    startPlaceRequest(kind);
  }

  async function search(kind, text, sequence) {
    const requestKey = `${currentCity.current}:${text.toLowerCase()}`;
    if (lastSearch.current[kind] === requestKey) return;
    lastSearch.current[kind] = requestKey;
    const controller = startPlaceRequest(kind);
    updatePlace(kind, { results: [], status: "Searching…" });
    try {
      let data;
      try {
        ({ data } = await getLocation("/locations/autocomplete", { cityKey: currentCity.current, q: text, sessionToken: placeSessions.current[kind] || "" }, controller.signal));
      } catch (failure) {
        if (controller.signal.aborted) throw failure;
        data = await browserAutocomplete(text, placeSessions.current[kind], bounds);
      }
      if (!controller.signal.aborted && searchSequence.current[kind] === sequence) updatePlace(kind, { results: data.slice(0, 5), status: data.length ? "" : "No matching Google location found. Try another address or landmark." });
    } catch (failure) {
      if (!controller.signal.aborted && searchSequence.current[kind] === sequence) updatePlace(kind, { status: failure.status === 429 ? "Suggestions are temporarily rate-limited. Choose a pin on the map if needed." : failure.message });
    }
  }

  function scheduleSearch(kind, value) {
    placeRequests.current[kind]?.abort();
    clearTimeout(searchTimers.current[kind]);
    invalidateRoute();
    const sequence = searchSequence.current[kind] + 1;
    searchSequence.current[kind] = sequence;
    lastSearch.current[kind] = "";
    if (!placeSessions.current[kind]) placeSessions.current[kind] = crypto.randomUUID();
    updatePlace(kind, { query: value, coordinates: null, address: "", results: [], status: "", confirmed: false, accuracy: null });
    if (value.trim().length < 3 || !currentCity.current) return;
    searchTimers.current[kind] = setTimeout(() => search(kind, value.trim(), sequence), 600);
  }

  async function chooseSuggestion(kind, result) {
    if (!result.placeId) return;
    const sessionToken = placeSessions.current[kind] || crypto.randomUUID();
    const selectionSequence = searchSequence.current[kind];
    const controller = startPlaceRequest(kind);
    updatePlace(kind, { results: [], status: "Loading selected location…" });
    try {
      let data;
      try {
        ({ data } = await getLocation("/locations/details", {
          cityKey: currentCity.current, placeId: result.placeId, sessionToken: sessionToken || "",
        }, controller.signal));
      } catch (failure) {
        if (controller.signal.aborted) throw failure;
        data = await browserPlaceDetails(result.placeId);
      }
      if (!controller.signal.aborted && searchSequence.current[kind] === selectionSequence) {
        // Place Details is authoritative. Never keep a prediction label if the
        // selected Place ID resolves to a different Google place.
        placeSessions.current[kind] = null;
        return pin(kind, data.coordinates, data.address, data.name || result.name || data.address);
      }
    } catch (failure) {
      if (!controller.signal.aborted) updatePlace(kind, { results: [], status: failure.message });
    }
  }

  async function confirmPlace(kind) {
    const place = places[kind];
    if (!place.coordinates || !currentCity.current) return;
    const coordinates = [...place.coordinates];
    const controller = startPlaceRequest(kind);
    setConfirming((current) => ({ ...current, [kind]: true }));
    updatePlace(kind, { status: "Confirming exact address…" });
    try {
      const { data } = await getLocation("/locations/reverse", {
        cityKey: currentCity.current, lon: coordinates[0], lat: coordinates[1],
      }, controller.signal);
      if (controller.signal.aborted) return;
      setPlaces((current) => {
        if (JSON.stringify(current[kind].coordinates) !== JSON.stringify(coordinates)) return current;
        return { ...current, [kind]: { ...current[kind], address: data || place.address, query: place.query || data || place.address, confirmed: true, status: "" } };
      });
    } catch (failure) {
      if (!controller.signal.aborted) updatePlace(kind, { status: failure.message });
    } finally {
      setConfirming((current) => ({ ...current, [kind]: false }));
    }
  }

  function currentLocation() {
    if (!navigator.geolocation) return setError("Current location is unavailable. Search an address or choose a map pin.");
    const key = cityKey;
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (currentCity.current === key) {
        const accuracy = Number(coords.accuracy);
        pin(activePin, [coords.longitude, coords.latitude]);
        updatePlace(activePin, { accuracy, status: Number.isFinite(accuracy) && accuracy > 50 ? `GPS accuracy is approximately ${Math.round(accuracy)} m. Move the pin to the exact location before confirming.` : "GPS location selected. Confirm the exact pin." });
      }
    }, () => {
      if (currentCity.current === key) setError("Could not access your location. Search an address or choose a map pin.");
    }, { timeout: 10000, maximumAge: 10000 });
  }

  useEffect(() => {
    if (!cityKey || !places.pickup.confirmed || !places.drop.confirmed || !places.pickup.coordinates || !places.drop.coordinates) return undefined;
    setError("");
    setRouteFailed(false);
    const controller = new AbortController();
    routeRequest.current = controller;
    setLoading(true);
    const timer = setTimeout(() => {
      apiJson(`${base}/route`, {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ cityKey, pickup: places.pickup.coordinates, drop: places.drop.coordinates }),
      }).then(({ data }) => {
        if (!controller.signal.aborted) setRoute(data);
      }).catch((failure) => {
        if (!controller.signal.aborted) {
          setError(failure.message);
          setRouteFailed(true);
        }
      }).finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [cityKey, places.pickup.coordinates, places.drop.coordinates, places.pickup.confirmed, places.drop.confirmed, routeRevision]);

  return (
    <main className="tn-container py-8">
      <h1 className="text-3xl font-bold text-tn-blue-deep sm:text-4xl">Transport Booking</h1>
      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <section className="grid content-start gap-4 rounded-2xl border border-tn-border bg-white p-4 sm:p-5">
          <label className="grid gap-2 text-sm font-semibold">Service city
            <select className={inputClass} value={cityKey} onChange={(event) => resetCity(event.target.value)}>
              <option value="">Select city</option>
              {cities.map((city) => <option value={city.key} key={city.key}>{city.name}</option>)}
            </select>
          </label>
          {["pickup", "drop"].map((kind) => (
            <PlaceFields key={kind} name={kind === "pickup" ? "Pickup" : "Drop"} place={places[kind]} disabled={!cityKey}
              pinActive={activePin === kind} onPin={() => setActivePin(kind)}
              setQuery={(value) => scheduleSearch(kind, value)}
              setLandmark={(value) => updatePlace(kind, { landmark: value })}
              onChoose={(result) => chooseSuggestion(kind, result)}
              onConfirm={() => confirmPlace(kind)}
              confirming={confirming[kind]} />
          ))}
          {loading && <p role="status" className="text-sm text-tn-muted">Calculating distance and available fares…</p>}
          {places.pickup.confirmed && places.drop.confirmed && !route && !loading && !error && <p role="status" className="text-sm text-tn-muted">Preparing vehicle options…</p>}
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          {routeFailed && <button type="button" className="tn-btn tn-btn-outline w-fit"
            onClick={() => setRouteRevision((value) => value + 1)}>Retry road route</button>}
          {route && (
            <p role="status" className="font-semibold text-tn-blue-deep">
              {(route.distanceMetres / 1000).toFixed(2)} km · About {Math.ceil(route.durationSeconds / 60)} min
            </p>
          )}
          {route && <TransportCheckout key={JSON.stringify([cityKey, places.pickup.coordinates, places.drop.coordinates, places.pickup.address, places.drop.address, places.pickup.landmark, places.drop.landmark])}
            cityKey={cityKey} places={places} route={route} preferredSubcategory={preferredSubcategory}
            refreshRoute={() => setRouteRevision((value) => value + 1)}
            routeLoading={loading} />}
        </section>
        <section aria-label="Pickup and drop map" className="relative isolate min-w-0">
          <GoogleTransportMap bounds={bounds} pickup={places.pickup.coordinates} drop={places.drop.coordinates}
            pickupLabel={places.pickup.query} dropLabel={places.drop.query} route={route?.geometry}
            durationSeconds={route?.durationSeconds} activePin={activePin} onPin={pin} />
          <button type="button" disabled={!cityKey} className="tn-btn tn-btn-outline absolute right-3 top-3 z-[500] bg-white"
            onClick={currentLocation}>Use current location for {activePin === "pickup" ? "Pickup" : "Drop"}</button>
        </section>
      </div>
    </main>
  );
}
