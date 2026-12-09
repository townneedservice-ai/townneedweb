"use client";

import { useEffect, useRef } from "react";
import { googlePoint, useGoogleMap } from "./useGoogleMap";

export default function GoogleTransportMap({ bounds, boundary, pickup, drop, route, activePin, onPin }) {
  const container = useRef(null);
  const current = useRef({ activePin, onPin });
  const { context, error } = useGoogleMap(container);
  current.current = { activePin, onPin };

  useEffect(() => {
    if (!context) return;
    const listener = context.instance.addListener("click", ({ latLng }) => {
      if (latLng) current.current.onPin(current.current.activePin, [latLng.lng(), latLng.lat()]);
    });
    return () => listener.remove();
  }, [context]);

  useEffect(() => {
    if (context && bounds) {
      const { north, south, east, west } = bounds;
      context.instance.fitBounds({ north, south, east, west }, 24);
    }
  }, [context, bounds]);

  useEffect(() => {
    if (!context || !boundary?.coordinates?.[0]) return;
    const polygon = new context.maps.Polygon({
      map: context.instance, paths: boundary.coordinates[0].map(googlePoint),
      fillColor: "#1459ed", fillOpacity: 0.08, strokeColor: "#1459ed", strokeWeight: 2, clickable: false,
    });
    return () => polygon.setMap(null);
  }, [context, boundary]);

  useEffect(() => {
    if (!context) return;
    const { maps, instance } = context;
    const markers = [["pickup", pickup], ["drop", drop]].flatMap(([kind, point]) => {
      if (!point) return [];
      const marker = new maps.Marker({ map: instance, position: googlePoint(point), draggable: true,
        title: kind === "pickup" ? "Pickup" : "Drop", label: kind === "pickup" ? "P" : "D" });
      const listener = marker.addListener("dragend", ({ latLng }) => {
        if (latLng) current.current.onPin(kind, [latLng.lng(), latLng.lat()]);
      });
      return [{ marker, listener }];
    });
    return () => markers.forEach(({ marker, listener }) => { listener.remove(); marker.setMap(null); });
  }, [context, pickup, drop]);

  useEffect(() => {
    if (!context || !route?.coordinates?.length) return;
    const { maps, instance } = context;
    const path = route.coordinates.map(googlePoint);
    const line = new maps.Polyline({ map: instance, path, strokeColor: "#1459ed", strokeWeight: 5 });
    const viewport = new maps.LatLngBounds();
    path.forEach((point) => viewport.extend(point));
    if (pickup) viewport.extend(googlePoint(pickup));
    if (drop) viewport.extend(googlePoint(drop));
    instance.fitBounds(viewport, 28);
    return () => line.setMap(null);
  }, [context, route, pickup, drop]);

  return (
    <div className="relative h-[340px] min-w-0 overflow-hidden rounded-2xl bg-slate-100 lg:h-[550px]">
      <div ref={container} aria-label="Interactive Google transport map" className="h-full w-full" />
      {error && <p role="alert" className="absolute inset-x-3 bottom-3 rounded-lg bg-white px-3 py-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
