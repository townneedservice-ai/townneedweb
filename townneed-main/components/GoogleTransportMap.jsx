"use client";

import { useEffect, useRef } from "react";
import { googlePoint, useGoogleMap } from "./useGoogleMap";

export default function GoogleTransportMap({ bounds, pickup, drop, pickupLabel, dropLabel, route, durationSeconds, activePin, onPin, readOnly = false }) {
  const container = useRef(null);
  const current = useRef({ activePin, onPin });
  const { context, error } = useGoogleMap(container);
  current.current = { activePin, onPin };

  useEffect(() => {
    if (!context || readOnly) return;
    const listener = context.instance.addListener("click", ({ latLng }) => {
      if (latLng) current.current.onPin(current.current.activePin, [latLng.lng(), latLng.lat()]);
    });
    return () => listener.remove();
  }, [context, readOnly]);

  useEffect(() => {
    if (context && bounds) {
      const { north, south, east, west } = bounds;
      context.instance.fitBounds({ north, south, east, west }, { top: 92, right: 32, bottom: 48, left: 32 });
    }
  }, [context, bounds]);

  useEffect(() => {
    if (!context || !activePin) return;
    const point = activePin === "pickup" ? pickup : drop;
    if (!point) return;
    context.instance.panTo(googlePoint(point));
    if (context.instance.getZoom() < 16) context.instance.setZoom(16);
  }, [context, activePin, pickup, drop]);

  useEffect(() => {
    if (!context) return;
    const { maps, instance } = context;
    const markers = [["pickup", pickup], ["drop", drop]].flatMap(([kind, point]) => {
      if (!point) return [];
      const markerOptions = { map: instance, position: googlePoint(point), draggable: !readOnly,
        title: kind === "pickup" ? "Pickup" : "Drop", label: kind === "pickup" ? "P" : "D" };
      if (maps.SymbolPath?.CIRCLE) markerOptions.icon = { path: maps.SymbolPath.CIRCLE, scale: 10, fillColor: kind === "pickup" ? "#16a34a" : "#dc2626", fillOpacity: 1, strokeColor: "#ffffff", strokeWeight: 3 };
      const marker = new maps.Marker(markerOptions);
      const listener = !readOnly && marker.addListener("dragend", ({ latLng }) => {
        if (latLng) current.current.onPin(kind, [latLng.lng(), latLng.lat()]);
      });
      return [{ marker, listener }];
    });
    return () => markers.forEach(({ marker, listener }) => { listener?.remove?.(); marker.setMap(null); });
  }, [context, pickup, drop, readOnly]);

  useEffect(() => {
    if (!context?.maps?.OverlayView) return;
    const { maps, instance } = context;
    const labels = [[pickup, pickupLabel], [drop, dropLabel]].flatMap(([point, text]) => {
      if (!point || !text) return [];
      class PlaceLabelOverlay extends maps.OverlayView {
        constructor() { super(); this.position = googlePoint(point); }
        onAdd() {
          this.element = document.createElement("div");
          this.element.textContent = text;
          Object.assign(this.element.style, { background: "white", border: "1px solid #d1d5db", borderRadius: "5px", boxShadow: "0 1px 4px #0004", color: "#111827", fontSize: "12px", fontWeight: "600", maxWidth: "180px", overflow: "hidden", padding: "4px 7px", pointerEvents: "none", textOverflow: "ellipsis", whiteSpace: "nowrap" });
          this.getPanes().floatPane.appendChild(this.element);
        }
        draw() {
          const projection = this.getProjection();
          if (!projection || !this.element) return;
          const pixel = projection.fromLatLngToDivPixel(this.position);
          this.element.style.position = "absolute";
          this.element.style.left = `${pixel.x - this.element.offsetWidth / 2}px`;
          this.element.style.top = `${pixel.y - this.element.offsetHeight - 15}px`;
        }
        onRemove() { this.element?.remove(); }
      }
      const overlay = new PlaceLabelOverlay();
      overlay.setMap(instance);
      return [overlay];
    });
    return () => labels.forEach((label) => label.setMap(null));
  }, [context, pickup, drop, pickupLabel, dropLabel]);

  useEffect(() => {
    if (!context || !route?.coordinates?.length || !Number.isFinite(Number(durationSeconds))) return;
    const { maps, instance } = context;
    const path = route.coordinates.map(googlePoint);
    const casing = new maps.Polyline({ map: instance, path, strokeColor: "#ffffff", strokeOpacity: 1, strokeWeight: 11, zIndex: 10 });
    const line = new maps.Polyline({ map: instance, path, strokeColor: "#4f1fd1", strokeOpacity: 1, strokeWeight: 7, zIndex: 11 });
    const viewport = new maps.LatLngBounds();
    path.forEach((point) => viewport.extend(point));
    if (pickup) viewport.extend(googlePoint(pickup));
    if (drop) viewport.extend(googlePoint(drop));
    instance.fitBounds(viewport, { top: 92, right: 32, bottom: 48, left: 32 });
    let duration = null;
    if (maps.OverlayView) {
      class DurationOverlay extends maps.OverlayView {
      onAdd() {
        this.element = document.createElement("div");
        this.element.textContent = `Route ${Math.ceil(Number(durationSeconds) / 60)} min`;
        Object.assign(this.element.style, { background: "#1648d8", border: "2px solid white", borderRadius: "4px", boxShadow: "0 2px 6px #0005", color: "white", fontSize: "14px", fontWeight: "700", padding: "7px 10px", whiteSpace: "nowrap" });
        this.getPanes().floatPane.appendChild(this.element);
      }
      draw() {
        const projection = this.getProjection();
        if (!projection || !this.element) return;
        const point = projection.fromLatLngToDivPixel(path[Math.floor(path.length / 2)]);
        this.element.style.position = "absolute";
        this.element.style.left = `${point.x - this.element.offsetWidth / 2}px`;
        this.element.style.top = `${point.y - this.element.offsetHeight - 8}px`;
      }
      onRemove() { this.element?.remove(); }
      }
      duration = new DurationOverlay();
      duration.setMap(instance);
    }
    return () => { casing.setMap(null); line.setMap(null); duration?.setMap(null); };
  }, [context, route, durationSeconds, pickup, drop]);

  return (
    <div className={"relative min-w-0 overflow-hidden rounded-2xl bg-slate-100 " + (readOnly ? "h-64" : "h-[340px] lg:h-[550px]")}>
      <div ref={container} aria-label={readOnly ? "Saved Google route map" : "Interactive Google transport map"} className="h-full w-full" />
      {error && <p role="alert" className="absolute inset-x-3 bottom-3 rounded-lg bg-white px-3 py-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
