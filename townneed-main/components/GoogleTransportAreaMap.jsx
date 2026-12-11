"use client";

import { useEffect, useRef, useState } from "react";
import { googlePoint, useGoogleMap } from "./useGoogleMap";

export default function GoogleTransportAreaMap({ boundary, onApply }) {
  const container = useRef(null);
  const polygon = useRef(null);
  const { context, error } = useGoogleMap(container);
  const [editing, setEditing] = useState(false);
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!context) return;
    const { maps, instance } = context;
    const shape = new maps.Polygon({
      map: instance, fillColor: "#1459ed", fillOpacity: 0.12,
      strokeColor: "#1459ed", strokeWeight: 2,
    });
    polygon.current = shape;
    const addPoint = ({ latLng }) => {
      if (!latLng || !shape.getEditable() || shape.getPath().getLength() >= 500) return;
      shape.getPath().push(latLng);
      setCount(shape.getPath().getLength());
    };
    const add = instance.addListener("click", addPoint);
    // A filled Polygon consumes map clicks, so listen on the shape as well.
    const addInsideShape = shape.addListener("click", addPoint);
    const remove = shape.addListener("contextmenu", ({ vertex }) => {
      if (shape.getEditable() && Number.isInteger(vertex)) {
        shape.getPath().removeAt(vertex);
        setCount(shape.getPath().getLength());
      }
    });
    return () => {
      add.remove();
      addInsideShape.remove();
      remove.remove();
      shape.setMap(null);
      polygon.current = null;
    };
  }, [context]);

  useEffect(() => {
    if (!context || !polygon.current) return;
    const path = boundary?.coordinates?.[0]?.slice(0, -1).map(googlePoint) || [];
    polygon.current.setPath(path);
    polygon.current.setEditable(false);
    setEditing(false);
    setCount(path.length);
    if (path.length) {
      const bounds = new context.maps.LatLngBounds();
      path.forEach((point) => bounds.extend(point));
      context.instance.fitBounds(bounds, 24);
    }
  }, [context, boundary]);

  function edit(clear = false) {
    const shape = polygon.current;
    if (!shape) return;
    if (clear) shape.setPath([]);
    shape.setEditable(true);
    setCount(shape.getPath().getLength());
    setEditing(true);
  }

  function apply() {
    const points = polygon.current.getPath().getArray().map((point) => [point.lng(), point.lat()]);
    if (points.length < 3) return;
    onApply({ type: "Polygon", coordinates: [[...points, points[0]]] });
    polygon.current.setEditable(false);
    setEditing(false);
  }

  function reset() {
    const path = boundary?.coordinates?.[0]?.slice(0, -1).map(googlePoint) || [];
    polygon.current.setPath(path);
    polygon.current.setEditable(false);
    setEditing(false);
    setCount(path.length);
  }

  return (
    <div className="grid gap-2 rounded-xl border border-tn-border bg-white p-2">
      <div ref={container} className="h-64 rounded-lg bg-slate-100" aria-label="Google service area boundary map" />
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {context && <div className="flex flex-wrap items-center gap-2">
        {editing ? <>
          <p className="w-full text-sm">Click to add a point, drag a point to move it, or right-click a point to remove it.</p>
          <button type="button" className="tn-btn tn-btn-outline" onClick={() => {
            const path = polygon.current.getPath();
            if (path.getLength()) path.pop();
            setCount(path.getLength());
          }}>Undo point</button>
          <button type="button" className="tn-btn tn-btn-primary" onClick={apply} disabled={count < 3}>Apply to draft</button>
          <button type="button" className="tn-btn tn-btn-outline" onClick={reset}>Reset draft</button>
        </> : <>
          <button type="button" className="tn-btn tn-btn-outline" onClick={() => edit()}>Edit on map</button>
          <button type="button" className="tn-btn tn-btn-outline" onClick={() => edit(true)}>Start new boundary</button>
        </>}
      </div>}
    </div>
  );
}
