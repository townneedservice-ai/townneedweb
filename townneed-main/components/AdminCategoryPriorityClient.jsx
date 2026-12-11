"use client";

import { useEffect, useMemo, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { apiJson } from "@/lib/api";

function orderCategories(categories, priorities) {
  const priorityMap = new Map((priorities || []).map((item) => [Number(item.categoryId), Number(item.priority)]));
  return [...categories].sort((a, b) => {
    const aPriority = priorityMap.get(a.id);
    const bPriority = priorityMap.get(b.id);
    if (aPriority != null && bPriority != null) return aPriority - bPriority;
    if (aPriority != null) return -1;
    if (bPriority != null) return 1;
    return a.id - b.id;
  });
}

export function AdminCategoryPriorityClient() {
  const [cities, setCities] = useState([]);
  const [cityKey, setCityKey] = useState("");
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiJson("/api/v1/admin/category-priorities").then(({ data }) => {
      if (!active) return;
      setCities(data.cities || []);
      if (data.cities?.[0]) setCityKey(data.cities[0].key);
    }).catch((failure) => active && setError(failure.message)).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!cityKey) return undefined;
    let active = true;
    setLoading(true);
    setMessage("");
    setError("");
    apiJson(`/api/v1/admin/category-priorities?cityKey=${encodeURIComponent(cityKey)}`).then(({ data }) => {
      if (!active) return;
      setCategories(orderCategories(data.categories || [], data.priorities || []));
    }).catch((failure) => active && setError(failure.message)).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [cityKey]);

  const selectedCity = useMemo(() => cities.find((city) => city.key === cityKey), [cities, cityKey]);

  function move(index, direction) {
    setCategories((current) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= current.length) return current;
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
  }

  async function save() {
    if (!cityKey || saving) return;
    setSaving(true);
    setMessage("");
    setError("");
    try {
      await apiJson(`/api/v1/admin/category-priorities/${encodeURIComponent(cityKey)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: categories.map((category) => ({ categoryId: category.id })) }),
      });
      setMessage(`Category order saved for ${selectedCity?.name || "this city"}.`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return <AdminShell title="Category Priority" active="/admin/category-priority">
    <div className="max-w-3xl">
      <div className="mb-5"><h2 className="text-xl font-bold text-tn-blue-deep">City-wise category priority</h2><p className="mt-1 text-sm text-tn-muted">Set the order in which service categories appear for each city.</p></div>
      {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>}
      <section className="rounded-2xl border border-tn-border bg-white p-5">
        <label className="grid max-w-sm gap-1 text-sm font-semibold text-tn-blue-deep">Select city<select className="rounded-xl border border-tn-border bg-white px-3 py-2.5 font-normal" value={cityKey} onChange={(event) => setCityKey(event.target.value)}><option value="">Select city</option>{cities.map((city) => <option key={city.key} value={city.key}>{city.name}</option>)}</select></label>
        {loading ? <p role="status" className="mt-5 text-sm text-tn-muted">Loading categories…</p> : cityKey ? <><div className="mt-5 grid gap-2" aria-label={`Category order for ${selectedCity?.name || cityKey}`}>{categories.map((category, index) => <div key={category.id} className="flex items-center gap-3 rounded-xl border border-tn-border bg-slate-50 px-3 py-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-tn-blue text-sm font-bold text-white">{index + 1}</span><span className="min-w-0 flex-1 font-semibold text-tn-blue-deep">{category.label}</span><div className="flex gap-1"><button type="button" aria-label={`Move ${category.label} up`} disabled={index === 0} onClick={() => move(index, -1)} className="rounded-lg border border-tn-border bg-white px-3 py-1.5 text-sm font-bold disabled:opacity-40">↑</button><button type="button" aria-label={`Move ${category.label} down`} disabled={index === categories.length - 1} onClick={() => move(index, 1)} className="rounded-lg border border-tn-border bg-white px-3 py-1.5 text-sm font-bold disabled:opacity-40">↓</button></div></div>)}</div><button type="button" disabled={saving || !categories.length} onClick={save} className="tn-btn tn-btn-primary mt-5">{saving ? "Saving..." : "Save category order"}</button><p className="mt-3 text-xs text-tn-muted">Categories without a city-specific order use the default order.</p></> : <p className="mt-5 text-sm text-tn-muted">Select a city to arrange its categories.</p>}
      </section>
    </div>
  </AdminShell>;
}
