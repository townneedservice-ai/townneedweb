"use client";

import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";

export function AdminServiceCities() {
  const [cities, setCities] = useState([]);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiJson("/api/v1/cities").then(({ data }) => {
      if (active) setCities(data);
    }).catch(() => {
      if (active) setError("Could not load service cities.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  async function addCity(event) {
    event.preventDefault();
    if (saving || !name.trim()) return;

    setSaving(true);
    setError("");
    try {
      const { data } = await apiJson("/api/v1/admin/cities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      setCities((current) => [...current, data].sort((a, b) => a.localeCompare(b)));
      setName("");
    } catch (requestError) {
      setError(requestError.message || "Could not add the city.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section id="service-cities" className="mb-8 scroll-mt-24 rounded-[16px] border border-tn-border bg-white p-5">
      <h2 className="text-[22px] font-bold text-tn-blue-deep">Service cities</h2>
      <form onSubmit={addCity} className="mt-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-tn-ink">
          City name
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            required
            className="rounded-xl border border-tn-border px-3 py-2.5"
          />
        </label>
        <button type="submit" disabled={loading || saving || !name.trim()} className="tn-btn tn-btn-primary">
          {saving ? "Adding..." : "Add city"}
        </button>
      </form>
      {error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p> : null}
      {loading ? <p className="mt-4 text-sm text-tn-muted">Loading cities...</p> : (
        cities.length ? (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Configured service cities">
            {cities.map((city) => <li key={city} className="rounded-full border border-tn-border px-3 py-1 text-sm">{city}</li>)}
          </ul>
        ) : <p className="mt-4 text-sm text-tn-muted">No service cities added yet.</p>
      )}
    </section>
  );
}
