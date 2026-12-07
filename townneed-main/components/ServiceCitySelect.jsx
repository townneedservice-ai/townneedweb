"use client";

import { useRouter } from "next/navigation";

import { saveServiceCity } from "@/lib/service-city";

export function ServiceCitySelect({ cities, city, onChange, loading, error, className = "" }) {
  const router = useRouter();

  function selectCity(event) {
    const selected = event.target.value;
    saveServiceCity(selected);
    if (onChange) onChange(selected);
    else router.refresh();
  }

  return (
    <label className={`inline-flex w-full flex-col gap-2 text-sm font-semibold text-tn-ink sm:w-auto ${className}`}>
      Service city
      <select
        value={city}
        onChange={selectCity}
        disabled={loading || cities.length === 0}
        className="w-full rounded-xl border border-tn-border bg-white px-4 py-2.5 sm:min-w-48"
      >
        <option value="">{loading ? "Loading cities..." : "Select your city"}</option>
        {cities.map((name) => <option key={name} value={name}>{name}</option>)}
      </select>
      {error ? <span role="alert">{error}</span> : null}
      {!loading && !error && !cities.length ? <span>Service cities are not available yet.</span> : null}
    </label>
  );
}
