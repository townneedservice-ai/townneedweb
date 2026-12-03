"use client";

import { useRouter } from "next/navigation";

import { saveServiceCity } from "@/lib/service-city";

export function ServiceCitySelect({ cities, city, onChange, loading, error }) {
  const router = useRouter();

  function selectCity(event) {
    const selected = event.target.value;
    saveServiceCity(selected);
    if (onChange) onChange(selected);
    else router.refresh();
  }

  return (
    <label className="inline-flex flex-col gap-2 text-sm font-semibold text-tn-ink">
      Service city
      <select
        value={city}
        onChange={selectCity}
        disabled={loading || Boolean(error) || cities.length === 0}
        className="min-w-48 rounded-xl border border-tn-border bg-white px-4 py-2.5"
      >
        <option value="">{loading ? "Loading cities..." : "Select your city"}</option>
        {cities.map((name) => <option key={name} value={name}>{name}</option>)}
      </select>
      {error ? <span role="alert">{error}</span> : null}
      {!loading && !error && !cities.length ? <span>Service cities are not available yet.</span> : null}
    </label>
  );
}
