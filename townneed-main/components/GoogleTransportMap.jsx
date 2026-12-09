"use client";

import { useEffect, useRef, useState } from "react";

let googleMapsPromise;

function loadGoogleMaps() {
  if (typeof window === "undefined") return Promise.reject(new Error("Google Maps is only available in the browser."));
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (!process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) return Promise.reject(new Error("Google Maps is not configured for local testing."));
  if (!googleMapsPromise) {
    googleMapsPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY)}&v=weekly`;
      script.async = true;
      script.onload = () => resolve(window.google.maps);
      script.onerror = () => reject(new Error("Google Maps could not be loaded."));
      document.head.appendChild(script);
    });
  }
  return googleMapsPromise;
}

export default function GoogleTransportMap({ bounds, pickup, drop, route, activePin, onPin }) {
  const container = useRef(null);
  const map = useRef(null);
  const markers = useRef({});
  const polyline = useRef(null);
  const current = useRef({ activePin, onPin });
  const [error, setError] = useState("");
  current.current = { activePin, onPin };

  useEffect(() => {
    let disposed = false;
    loadGoogleMaps().then((maps) => {
      if (disposed || !container.current) return;
      const instance = new maps.Map(container.current, { center: { lat: 23.71177, lng: 76.01571 }, zoom: 13, mapTypeControl: false, streetViewControl: false, fullscreenControl: false });
      instance.addListener("click", ({ latLng }) => current.current.onPin(current.current.activePin, [latLng.lng(), latLng.lat()]));
      map.current = instance;
    }).catch((failure) => { if (!disposed) setError(failure.message); });
    return () => { disposed = true; polyline.current?.setMap(null); Object.values(markers.current).forEach((marker) => marker.setMap(null)); };
  }, []);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !window.google?.maps) return;
    if (bounds) {
      const viewport = new window.google.maps.LatLngBounds({ lat: bounds.south, lng: bounds.west }, { lat: bounds.north, lng: bounds.east });
      instance.fitBounds(viewport, 24);
    }
  }, [bounds]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !window.google?.maps) return;
    for (const [kind, point] of [["pickup", pickup], ["drop", drop]]) {
      const existing = markers.current[kind];
      if (!point) { existing?.setMap(null); delete markers.current[kind]; continue; }
      const position = { lat: point[1], lng: point[0] };
      if (existing) { existing.setPosition(position); continue; }
      const marker = new window.google.maps.Marker({ map: instance, position, draggable: true, title: kind === "pickup" ? "Pickup" : "Drop", label: kind === "pickup" ? "P" : "D", icon: { path: window.google.maps.SymbolPath.CIRCLE, scale: 10, fillColor: kind === "pickup" ? "#047857" : "#dc2626", fillOpacity: 1, strokeColor: "#ffffff", strokeWeight: 2 } });
      marker.addListener("dragend", () => { const position = marker.getPosition(); current.current.onPin(kind, [position.lng(), position.lat()]); });
      markers.current[kind] = marker;
    }
  }, [pickup, drop]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !window.google?.maps) return;
    polyline.current?.setMap(null);
    if (!route?.coordinates?.length) return;
    polyline.current = new window.google.maps.Polyline({ map: instance, path: route.coordinates.map(([lng, lat]) => ({ lat, lng })), strokeColor: "#1459ed", strokeOpacity: 0.9, strokeWeight: 5 });
    const viewport = new window.google.maps.LatLngBounds();
    route.coordinates.forEach(([lng, lat]) => viewport.extend({ lat, lng }));
    instance.fitBounds(viewport, 28);
  }, [route]);

  return <div className="relative h-[340px] min-w-0 overflow-hidden rounded-2xl bg-slate-100 lg:h-[550px]"><div ref={container} aria-label="Interactive Google transport map" className="h-full w-full" />{error && <p role="alert" className="absolute inset-x-3 bottom-3 rounded-lg bg-white/95 px-3 py-2 text-sm text-red-700 shadow">{error}</p>}</div>;
}
