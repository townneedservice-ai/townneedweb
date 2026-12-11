"use client";

import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";

export function AdminServiceCities() {
  const [cities, setCities] = useState([]);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiJson("/api/v1/admin/cities/availability").then(({ data }) => {
      if (active) setCities(Array.isArray(data) ? data : []);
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
      setCities((current) => [...current, { key: data.toLowerCase(), name: data, normalServiceCount: 0, isTransportEnabled: false, customerVisible: false }].sort((a, b) => a.name.localeCompare(b.name)));
      setName("");
    } catch (requestError) {
      setError(requestError.message || "Could not add the city.");
    } finally {
      setSaving(false);
    }
  }

  async function removeCity(city) {
    if (removing) return;
    if (!window.confirm(`Remove ${city.name} from service cities?`)) return;
    setRemoving(city.name);
    setError("");
    try {
      await apiJson(`/api/v1/admin/cities/${encodeURIComponent(city.key)}`, { method: "DELETE" });
      setCities((current) => current.filter((item) => item.key !== city.key));
    } catch (requestError) {
      setError(requestError.message || "Could not remove the city.");
    } finally {
      setRemoving("");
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
            {cities.map((city) => <li key={city.key} className="flex flex-wrap items-center gap-2 rounded-xl border border-tn-border px-3 py-2 text-sm"><span className="font-semibold">{city.name}</span><span className="text-xs text-tn-muted">{city.normalServiceCount} service{city.normalServiceCount === 1 ? "" : "s"} · transport {city.isTransportEnabled ? "enabled" : "disabled"} · customer {city.customerVisible ? "visible" : "hidden"}</span><button type="button" onClick={() => removeCity(city)} disabled={Boolean(removing)} aria-label={`Remove ${city.name}`} className="font-bold text-red-600 hover:text-red-800 disabled:opacity-50">×</button></li>)}
          </ul>
        ) : <p className="mt-4 text-sm text-tn-muted">No service cities added yet.</p>
      )}
    </section>
  );
}
