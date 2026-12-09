"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const tileUrl = process.env.NEXT_PUBLIC_TRANSPORT_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const tilesAttribution = process.env.NEXT_PUBLIC_TRANSPORT_TILE_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';

function markerIcon(kind) {
  const color = kind === "pickup" ? "#047857" : "#1d4ed8";
  return L.divIcon({
    className: "",
    html: `<span aria-hidden="true" style="display:grid;place-items:center;width:28px;height:28px;border-radius:50%;border:2px solid white;background:${color};color:white;font-weight:700;box-shadow:0 1px 5px #0006">${kind === "pickup" ? "P" : "D"}</span>`,
    iconSize: [28, 28], iconAnchor: [14, 14],
  });
}

export default function TransportMap({ bounds, pickup, drop, route, activePin, onPin }) {
  const container = useRef(null);
  const map = useRef(null);
  const current = useRef({ activePin, onPin });
  const markers = useRef({});
  current.current = { activePin, onPin };

  useEffect(() => {
    const instance = L.map(container.current, { scrollWheelZoom: false }).setView([22, 79], 5);
    map.current = instance;
    L.tileLayer(tileUrl, { attribution: tilesAttribution, maxZoom: 19 }).addTo(instance);
    instance.on("click", ({ latlng }) => current.current.onPin(current.current.activePin, [latlng.lng, latlng.lat]));
    const resize = new ResizeObserver(() => instance.invalidateSize());
    resize.observe(container.current);
    return () => {
      resize.disconnect();
      instance.remove();
      map.current = null;
      markers.current = {};
    };
  }, []);

  useEffect(() => {
    if (bounds) map.current.fitBounds([[bounds.south, bounds.west], [bounds.north, bounds.east]], { padding: [24, 24] });
  }, [bounds]);

  useEffect(() => {
    const instance = map.current;
    for (const [kind, point] of [["pickup", pickup], ["drop", drop]]) {
      const existing = markers.current[kind];
      if (!point) {
        existing?.remove();
        delete markers.current[kind];
        continue;
      }
      const coordinates = [point[1], point[0]];
      if (existing) {
        existing.setLatLng(coordinates);
        continue;
      }
      const marker = L.marker(coordinates, { draggable: true, icon: markerIcon(kind), title: kind === "pickup" ? "Pickup pin" : "Drop pin" }).addTo(instance);
      marker.on("dragend", () => {
        const { lng, lat } = marker.getLatLng();
        current.current.onPin(kind, [lng, lat]);
      });
      markers.current[kind] = marker;
    }
  }, [pickup, drop]);

  useEffect(() => {
    if (!route) return undefined;
    const instance = map.current;
    const layer = L.geoJSON(route, { style: { color: "#1459ed", weight: 5 } }).addTo(instance);
    const routeBounds = layer.getBounds();
    for (const marker of Object.values(markers.current)) routeBounds.extend(marker.getLatLng());
    instance.fitBounds(routeBounds, { padding: [28, 28], maxZoom: 17 });
    const credit = 'Routing by <a href="https://openrouteservice.org/">openrouteservice</a>';
    instance.attributionControl.addAttribution(credit);
    return () => {
      layer.remove();
      instance.attributionControl?.removeAttribution(credit);
    };
  }, [route]);

  return <div ref={container} aria-label="Interactive transport map" className="h-[340px] min-w-0 rounded-2xl bg-slate-100 lg:h-[550px]" />;
}
