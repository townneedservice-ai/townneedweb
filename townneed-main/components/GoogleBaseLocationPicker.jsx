"use client";

import { useEffect, useRef, useState } from "react";
import { googlePoint, useGoogleMap } from "./useGoogleMap";

export function GoogleBaseLocationPicker({ address, latitude, longitude, onChange }) {
  const container = useRef(null);
  const current = useRef({ address, onChange });
  const [query, setQuery] = useState(address || "");
  const [message, setMessage] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [placesLibrary, setPlacesLibrary] = useState(null);
  const { context, error } = useGoogleMap(container);
  current.current = { address, onChange };

  useEffect(() => setQuery(address || ""), [address]);

  useEffect(() => {
    let active = true;
    if (!context?.maps?.importLibrary) return undefined;
    context.maps.importLibrary("places").then((library) => { if (active) setPlacesLibrary(library); }).catch(() => { if (active) setMessage("Places search is unavailable. Check that Places API (New) is enabled."); });
    return () => { active = false; };
  }, [context]);

  useEffect(() => {
    if (!placesLibrary?.AutocompleteSuggestion || query.trim().length < 2) {
      setSuggestions([]);
      return undefined;
    }
    let active = true;
    placesLibrary.AutocompleteSuggestion.fetchAutocompleteSuggestions({ input: query.trim(), includedRegionCodes: ["in"] })
      .then(({ suggestions: results = [] }) => { if (active) setSuggestions(results.map((item) => item.placePrediction).filter(Boolean).slice(0, 5)); })
      .catch(() => { if (active) setSuggestions([]); });
    return () => { active = false; };
  }, [context, query]);

  useEffect(() => {
    if (!context) return;
    const { maps, instance } = context;
    const point = Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude))
      ? googlePoint([Number(longitude), Number(latitude)]) : null;
    if (point) { instance.setCenter(point); instance.setZoom(16); }
    const marker = point ? new maps.Marker({ map: instance, position: point, draggable: true, title: "Driver base location" }) : null;
    const updateFromPoint = (latLng) => {
      if (!latLng) return;
      const next = [latLng.lng(), latLng.lat()];
      const label = `Pinned location (${next[1].toFixed(6)}, ${next[0].toFixed(6)})`;
      current.current.onChange({ address: label, latitude: next[1], longitude: next[0] });
      setQuery(label);
    };
    const mapClick = instance.addListener("click", ({ latLng }) => updateFromPoint(latLng));
    const drag = marker?.addListener("dragend", ({ latLng }) => updateFromPoint(latLng));
    return () => { mapClick.remove(); drag?.remove(); marker?.setMap(null); };
  }, [context, latitude, longitude]);

  async function search(event) {
    if (!placesLibrary?.AutocompleteSuggestion || !query.trim()) return;
    setMessage("");
    const { suggestions: results = [] } = await placesLibrary.AutocompleteSuggestion.fetchAutocompleteSuggestions({ input: query.trim(), includedRegionCodes: ["in"] });
    const prediction = results[0]?.placePrediction;
    if (!prediction) { setMessage("Location not found. Select a suggestion from the list."); return; }
    selectSuggestion(prediction);
  }

  function selectSuggestion(suggestion) {
    const place = suggestion.toPlace();
    place.fetchFields({ fields: ["displayName", "formattedAddress", "location"] }).then(() => {
      const location = place.location;
      if (!location) return;
      const label = place.formattedAddress || place.displayName || suggestion.text?.toString() || query;
      current.current.onChange({ address: label, latitude: location.lat(), longitude: location.lng() });
      setQuery(label); setSuggestions([]);
      context.instance.panTo(location); context.instance.setZoom(16);
    }).catch(() => setMessage("Could not load that place. Please select another suggestion."));
  }

  return <div className="mt-3 overflow-hidden rounded-xl border border-tn-border bg-white">
    <div className="relative flex gap-2 border-b border-tn-border p-2">
      <input aria-label="Search base location on Google Maps" className="min-w-0 flex-1 rounded-lg border border-tn-border px-3 py-2 text-sm" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); search(event); } }} placeholder="Search driver base location" />
      <button type="button" onClick={search} className="rounded-lg bg-tn-blue px-3 py-2 text-sm font-semibold text-white">Search</button>
      {suggestions.length > 0 && <div className="absolute left-2 right-2 top-[calc(100%-1px)] z-20 overflow-hidden rounded-b-lg border border-tn-border bg-white shadow-lg">{suggestions.map((suggestion) => <button type="button" key={suggestion.placeId} className="block w-full border-b border-slate-100 px-3 py-2 text-left text-sm hover:bg-slate-50" onMouseDown={(event) => event.preventDefault()} onClick={() => selectSuggestion(suggestion)}>{suggestion.text?.toString?.() || "Select location"}</button>)}</div>}
    </div>
    <div ref={container} className="h-56 w-full" aria-label="Google base location map" />
    <p className="px-3 py-2 text-xs text-tn-muted">Search a place or click/drag the pin to set the exact base location.</p>
    {(message || error) && <p role="alert" className="px-3 pb-3 text-xs text-red-700">{message || error}</p>}
  </div>;
}
