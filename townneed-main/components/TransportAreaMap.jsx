"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { apiJson } from "@/lib/api";

function ringPoints(boundary) {
  const ring = boundary?.type === "Polygon" ? boundary.coordinates?.[0] : null;
  return Array.isArray(ring) ? ring.slice(0, -1) : [];
}

function closeRing(points) {
  if (points.length < 3) return [];
  return [...points, points[0]];
}

export default function TransportAreaMap({ cityKey, boundary, onApply }) {
  const container = useRef(null);
  const map = useRef(null);
  const polygon = useRef(null);
  const markers = useRef([]);
  const currentPoints = useRef([]);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => ringPoints(boundary));
  const [tileError, setTileError] = useState(false);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchMessage, setSearchMessage] = useState("");
  const editingRef = useRef(false);

  const initialPoints = useMemo(() => ringPoints(boundary), [boundary]);

  useEffect(() => {
    currentPoints.current = draft;
  }, [draft]);

  useEffect(() => {
    editingRef.current = editing;
  }, [editing]);

  useEffect(() => {
    if (!editing) setDraft(initialPoints);
  }, [initialPoints, editing]);

  useEffect(() => {
    if (!container.current) return undefined;
    const instance = L.map(container.current, { scrollWheelZoom: false });
    map.current = instance;
    const tiles = L.tileLayer(process.env.NEXT_PUBLIC_TRANSPORT_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: process.env.NEXT_PUBLIC_TRANSPORT_TILE_ATTRIBUTION || "© OpenStreetMap contributors",
      maxZoom: 19,
    });
    tiles.on("tileerror", () => setTileError(true));
    tiles.addTo(instance);
    instance.setView([23.71177, 76.01571], 13);
    instance.on("click", ({ latlng }) => {
      if (!editingRef.current) return;
      setDraft((points) => [...points, [latlng.lng, latlng.lat]]);
    });
    const resize = new ResizeObserver(() => instance.invalidateSize());
    resize.observe(container.current);
    return () => {
      resize.disconnect();
      instance.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    if (cityKey === "agar" && map.current) {
      map.current.setView([23.71177, 76.01571], 13);
    }
  }, [cityKey]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    polygon.current?.remove();
    markers.current.forEach((marker) => marker.remove());
    markers.current = [];
    const ring = closeRing(draft);
    if (ring.length >= 4) {
      polygon.current = L.polygon(ring.map(([lon, lat]) => [lat, lon]), { color: "#1459ed", weight: 2, fillOpacity: 0.12 }).addTo(instance);
    }
    if (editing) {
      markers.current = draft.map((point, index) => {
        const marker = L.marker([point[1], point[0]], { draggable: true }).addTo(instance);
        marker.bindTooltip("Click to remove this point", { direction: "top" });
        marker.on("click", (event) => {
          event.originalEvent?.stopPropagation();
          setDraft((points) => points.filter((_, itemIndex) => itemIndex !== index));
        });
        marker.on("dragend", () => {
          const { lat, lng } = marker.getLatLng();
          setDraft((points) => points.map((item, itemIndex) => itemIndex === index ? [lng, lat] : item));
        });
        return marker;
      });
    }
  }, [draft, editing]);

  function startEditing(replace = false) {
    setDraft(replace ? [] : initialPoints);
    setEditing(true);
  }

  function resetDraft() {
    setDraft(initialPoints);
    setEditing(false);
  }

  function applyDraft() {
    if (draft.length < 3) return;
    onApply({ type: "Polygon", coordinates: [closeRing(draft)] });
    setEditing(false);
  }

  async function searchLocation(event) {
    event.preventDefault();
    const text = query.trim();
    if (!cityKey || text.length < 3 || !map.current) return;
    setSearching(true);
    setSearchMessage("");
    try {
      const { data } = await apiJson(`/api/v1/transport/locations/search?${new URLSearchParams({ cityKey, q: text })}`);
      if (!data.length) {
        setSearchMessage("No mapped result found. Try a fuller address or move the map manually.");
        return;
      }
      const [first] = data;
      map.current.setView([first.coordinates[1], first.coordinates[0]], 15);
      setSearchMessage(first.address);
    } catch (failure) {
      setSearchMessage(failure.message);
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="grid gap-2 rounded-xl border border-tn-border bg-white p-2">
      <div className="flex flex-wrap gap-2">
        <input className="min-w-0 flex-1 rounded-lg border border-tn-border px-3 py-2 text-sm" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search Agar city or location" aria-label="Search service area map" />
        <button type="button" className="tn-btn tn-btn-outline" onClick={searchLocation} disabled={searching || query.trim().length < 3}>{searching ? "Searching…" : "Search map"}</button>
      </div>
      {searchMessage && <p role="status" className="text-xs text-tn-muted">{searchMessage}</p>}
      <div className="relative">
        <div ref={container} className="h-64 rounded-lg bg-slate-100" aria-label="Service area boundary map" />
        {tileError && <p className="absolute inset-x-2 bottom-2 rounded-lg bg-white/95 px-3 py-2 text-xs text-red-700 shadow-sm">Base map tiles are unavailable. Check the network connection; the boundary editor is still available.</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-tn-muted">
        {editing ? (
          <>
            <span>Click to add points, drag a point to move it, or click a point to remove it.</span>
            <button type="button" className="tn-btn tn-btn-outline" onClick={() => setDraft((points) => points.slice(0, -1))} disabled={!draft.length}>Undo point</button>
            <button type="button" className="tn-btn tn-btn-primary" onClick={applyDraft} disabled={draft.length < 3}>Apply to draft</button>
            <button type="button" className="tn-btn tn-btn-outline" onClick={resetDraft}>Reset Boundary</button>
          </>
        ) : (
          <>
            <span>Review the current boundary on the map before saving.</span>
            <button type="button" className="tn-btn tn-btn-outline" onClick={startEditing}>Edit on map</button>
            <button type="button" className="tn-btn tn-btn-outline" onClick={() => startEditing(true)}>Start new boundary</button>
            <button type="button" className="tn-btn tn-btn-outline" onClick={resetDraft}>Reset Boundary</button>
          </>
        )}
      </div>
    </div>
  );
}
