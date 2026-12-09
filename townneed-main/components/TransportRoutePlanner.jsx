"use client";

import dynamic from "next/dynamic";
import { TransportCheckout } from "./TransportCustomer";
import { useEffect, useRef, useState } from "react";
import { apiJson } from "@/lib/api";
import { readServiceCity, SERVICE_CITY_CHANGED } from "@/lib/service-city";

const base = "/api/v1/transport";
const TransportMap = dynamic(() => import("./TransportMap"), { ssr: false, loading: () => <div className="h-[340px] rounded-2xl bg-slate-100 lg:h-[550px]" role="status">Loading map…</div> });
const inputClass = "w-full min-w-0 rounded-xl border border-tn-border bg-white px-3 py-2.5";
const empty = { coordinates: null, address: "", landmark: "", query: "", results: [], status: "" };

function getLocation(path, params, signal) {
  return apiJson(`${base}${path}?${new URLSearchParams(params)}`, { signal });
}

function PlaceFields({ name, place, setQuery, setLandmark, onSearch, onChoose, onPin, pinActive, disabled }) {
  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-2">
      <legend className="mb-2 font-semibold text-tn-blue-deep">{name}</legend>
      <div className="flex flex-wrap gap-2 sm:flex-nowrap">
        <input className={inputClass} aria-label={`${name} address search`} value={place.query}
          onChange={(event) => setQuery(event.target.value)} placeholder="Search address or choose a pin" maxLength={120} />
        <button type="button" onClick={onSearch} disabled={place.query.trim().length < 3}
          className="tn-btn tn-btn-outline shrink-0">Search</button>
      </div>
      {place.status && <p role="status" className="text-sm text-tn-muted">{place.status}</p>}
      {place.results.length > 0 && (
        <ul className="divide-y divide-tn-border rounded-lg border border-tn-border">
          {place.results.map((result, index) => (
            <li key={index}><button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-tn-blue-tint"
              onClick={() => onChoose(result)}>{result.address}</button></li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-pressed={pinActive} onClick={onPin}
          className={`tn-btn ${pinActive ? "tn-btn-primary" : "tn-btn-outline"}`}>Set {name.toLowerCase()} pin</button>
        {place.coordinates && <span className="min-w-0 break-words text-sm text-tn-muted">{place.address || "Pin selected"}</span>}
      </div>
      <input className={inputClass} aria-label={`${name} landmark`} value={place.landmark}
        onChange={(event) => setLandmark(event.target.value)} placeholder="Landmark (optional)" maxLength={200} />
    </fieldset>
  );
}

export function TransportRoutePlanner({ preferredSubcategory = "" }) {
  const [cities, setCities] = useState([]);
  const [cityKey, setCityKey] = useState("");
  const [bounds, setBounds] = useState(null);
  const [places, setPlaces] = useState({ pickup: empty, drop: empty });
  const [activePin, setActivePin] = useState("pickup");
  const [route, setRoute] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const placeRequests = useRef({});
  const routeRequest = useRef(null);
  const currentCity = useRef("");

  function resetCity(key) {
    currentCity.current = key;
    routeRequest.current?.abort();
    Object.values(placeRequests.current).forEach((request) => request.abort());
    setCityKey(key);
    setBounds(null);
    setPlaces({ pickup: empty, drop: empty });
    setActivePin("pickup");
    setRoute(null);
    setLoading(false);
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
    getLocation("/service-area", { cityKey }, controller.signal).then(({ data }) => setBounds(data.bounds)).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [cityKey]);

  useEffect(() => () => {
    routeRequest.current?.abort();
    Object.values(placeRequests.current).forEach((request) => request.abort());
  }, []);

  function updatePlace(kind, values) {
    setPlaces((previous) => ({ ...previous, [kind]: { ...previous[kind], ...values } }));
  }

  function invalidateRoute() {
    routeRequest.current?.abort();
    setRoute(null);
    setLoading(false);
    setError("");
  }

  function startPlaceRequest(kind) {
    placeRequests.current[kind]?.abort();
    const controller = new AbortController();
    placeRequests.current[kind] = controller;
    return controller;
  }

  async function pin(kind, coordinates, address = "") {
    if (!currentCity.current) return;
    invalidateRoute();
    updatePlace(kind, {
      coordinates, address, query: address, results: [], status: "",
    });
    if (kind === "pickup" && !places.drop.coordinates) setActivePin("drop");
    const controller = startPlaceRequest(kind);
    if (address) return;
    try {
      const { data } = await getLocation("/locations/reverse", {
        cityKey: currentCity.current, lon: coordinates[0], lat: coordinates[1],
      }, controller.signal);
      if (!controller.signal.aborted && data) updatePlace(kind, { address: data, query: data });
    } catch {
      if (!controller.signal.aborted) updatePlace(kind, { status: "Pin saved. Add a landmark if needed." });
    }
  }

  async function search(kind) {
    const controller = startPlaceRequest(kind);
    updatePlace(kind, { results: [], status: "Searching…" });
    try {
      const { data } = await getLocation("/locations/search", { cityKey, q: places[kind].query }, controller.signal);
      if (!controller.signal.aborted) updatePlace(kind, { results: data, status: data.length ? "" : "Address not found. Select a pin on the map." });
    } catch (failure) {
      if (!controller.signal.aborted) updatePlace(kind, { status: failure.message });
    }
  }

  function currentLocation() {
    if (!navigator.geolocation) return setError("Current location is unavailable. Use a pickup pin.");
    const key = cityKey;
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (currentCity.current === key) pin("pickup", [coords.longitude, coords.latitude]);
    }, () => {
      if (currentCity.current === key) setError("Could not access your location. Search an address or set a pickup pin.");
    }, { timeout: 10000, maximumAge: 10000 });
  }

  async function calculateRoute() {
    invalidateRoute();
    const controller = new AbortController();
    routeRequest.current = controller;
    setLoading(true);
    try {
      const { data } = await apiJson(`${base}/route`, {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ cityKey, pickup: places.pickup.coordinates, drop: places.drop.coordinates }),
      });
      if (!controller.signal.aborted) setRoute(data);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure.message);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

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
              setQuery={(value) => {
                placeRequests.current[kind]?.abort();
                invalidateRoute();
                updatePlace(kind, { query: value, coordinates: null, address: "", results: [], status: "" });
              }}
              setLandmark={(value) => updatePlace(kind, { landmark: value })}
              onSearch={() => search(kind)} onChoose={(result) => pin(kind, result.coordinates, result.address)} />
          ))}
          <button type="button" className="tn-btn tn-btn-primary" disabled={loading || !places.pickup.coordinates || !places.drop.coordinates}
            onClick={calculateRoute}>{loading ? "Calculating route…" : "Calculate road distance"}</button>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          {route && (
            <p role="status" className="font-semibold text-tn-blue-deep">
              {(route.distanceMetres / 1000).toFixed(2)} km · About {Math.ceil(route.durationSeconds / 60)} min
            </p>
          )}
          {route && <TransportCheckout key={JSON.stringify([cityKey, places.pickup.coordinates, places.drop.coordinates, places.pickup.address, places.drop.address, places.pickup.landmark, places.drop.landmark])}
            cityKey={cityKey} places={places} preferredSubcategory={preferredSubcategory} />}
        </section>
        <section aria-label="Pickup and drop map" className="relative isolate min-w-0">
          <TransportMap bounds={bounds} pickup={places.pickup.coordinates} drop={places.drop.coordinates}
            route={route?.geometry} activePin={activePin} onPin={pin} />
          <button type="button" disabled={!cityKey} className="tn-btn tn-btn-outline absolute right-3 top-3 z-[500] bg-white"
            onClick={currentLocation}>Use current location</button>
        </section>
      </div>
    </main>
  );
}
