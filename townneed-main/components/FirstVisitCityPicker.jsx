"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { apiJson } from "@/lib/api";
import { readServiceCity, saveServiceCity, SERVICE_CITY_CHANGED } from "@/lib/service-city";

export function FirstVisitCityPicker() {
  const dialogRef = useRef(null);
  const router = useRouter();
  const [cities, setCities] = useState([]);
  const [city, setCity] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (readServiceCity(document.cookie)) return;

    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();

    const controller = new AbortController();
    setLoading(true);
    setError("");
    apiJson("/api/v1/cities", {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(6000)]),
    }).then(({ data }) => {
      if (!controller.signal.aborted) setCities(data);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Could not load cities.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });

    return () => controller.abort();
  }, [attempt]);

  function confirmCity(event) {
    event.preventDefault();
    if (!cities.includes(city)) return;

    saveServiceCity(city);
    dialogRef.current.close();
    window.dispatchEvent(new CustomEvent(SERVICE_CITY_CHANGED, { detail: city }));
    router.refresh();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="welcome-city-title"
      aria-describedby="welcome-city-description"
      onCancel={(event) => event.preventDefault()}
      className="m-auto w-[min(90vw,420px)] rounded-[24px] border border-tn-border bg-white p-6 text-tn-ink shadow-deep backdrop:bg-slate-950/55 sm:p-8"
    >
      <form onSubmit={confirmCity}>
        <h2 id="welcome-city-title" className="font-display text-2xl font-bold text-tn-blue-deep">
          Where do you need service?
        </h2>
        <p id="welcome-city-description" className="mt-2 text-sm text-tn-muted">
          Choose your city to see the services you can book.
        </p>
        <label htmlFor="welcome-city" className="mb-2 mt-5 block text-sm font-semibold">Service city</label>
        <select
          id="welcome-city"
          value={city}
          onChange={(event) => setCity(event.target.value)}
          disabled={loading || !cities.length}
          required
          className="w-full rounded-xl border border-tn-border bg-white px-4 py-3 text-sm"
        >
          <option value="">{loading ? "Loading cities..." : "Select your city"}</option>
          {cities.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        {!loading && !cities.length ? (
          <div className="mt-4 flex items-center justify-between gap-3 text-sm">
            <p role="status" className="text-tn-muted">{error || "Service cities are not available yet."}</p>
            <button type="button" onClick={() => setAttempt((current) => current + 1)} className="font-semibold text-tn-blue-deep">Retry</button>
          </div>
        ) : null}
        <button type="submit" disabled={!city || loading} className="tn-btn tn-btn-primary mt-5 w-full disabled:opacity-50">
          Continue
        </button>
      </form>
    </dialog>
  );
}
