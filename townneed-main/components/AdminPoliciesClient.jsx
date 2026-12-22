"use client";

import { useEffect, useMemo, useState } from "react";
import { FileText, Save } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { apiJson } from "@/lib/api";

const input = "w-full rounded-[10px] border border-tn-border bg-white px-3.5 py-2.5 text-[13.5px] outline-none focus:border-tn-blue";
const seededSlugs = [
  ["privacy-policy", "Privacy Policy"],
  ["terms-and-conditions", "Terms & Conditions"],
  ["cancellation-refund", "Cancellation & Refund Policy"],
  ["transport-safety", "Transport Safety Policy"],
  ["vendor-driver-terms", "Vendor & Driver Terms"],
  ["payment-policy", "Payment Policy"],
  ["grievance-redressal", "Grievance Redressal"],
  ["cookie-policy", "Cookie Policy"],
];

export function AdminPoliciesClient() {
  const [policies, setPolicies] = useState([]);
  const [selectedSlug, setSelectedSlug] = useState("");
  const [form, setForm] = useState(null);
  const [newPolicy, setNewPolicy] = useState({ slug: "", title: "", content: "", published: false });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await apiJson("/api/v1/admin/policies");
      const rows = result.data || [];
      setPolicies(rows);
      setSelectedSlug((current) => current || rows[0]?.slug || "");
    } catch (failure) {
      setError(failure.message || "Unable to load policies.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const selected = useMemo(() => policies.find((policy) => policy.slug === selectedSlug), [policies, selectedSlug]);

  useEffect(() => {
    if (selected) setForm({ title: selected.title, content: selected.content, published: selected.published });
  }, [selected]);

  const savePolicy = async (event) => {
    event.preventDefault();
    if (!selected || !form) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const result = await apiJson(`/api/v1/admin/policies/${encodeURIComponent(selected.slug)}`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form),
      });
      setPolicies((current) => current.map((item) => item.slug === selected.slug ? result.data : item));
      setNotice("Policy saved successfully.");
    } catch (failure) { setError(failure.message || "Unable to save policy."); }
    finally { setSaving(false); }
  };

  const createPolicy = async (event) => {
    event.preventDefault();
    setSaving(true); setError(""); setNotice("");
    try {
      const result = await apiJson("/api/v1/admin/policies", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(newPolicy),
      });
      setPolicies((current) => [...current, result.data]);
      setSelectedSlug(result.data.slug);
      setNewPolicy({ slug: "", title: "", content: "", published: false });
      setNotice("New policy created successfully.");
    } catch (failure) { setError(failure.message || "Unable to create policy."); }
    finally { setSaving(false); }
  };

  return (
    <AdminShell title="Policies" active="/admin/policies">
      <div className="mb-6">
        <div className="text-[12px] font-semibold uppercase tracking-[0.08em] text-tn-green-deep">Website content</div>
        <h2 className="mt-1 text-[22px] font-bold text-tn-blue-deep">Policies</h2>
        <p className="mt-1 text-sm text-tn-muted">Create, edit and publish the policies shown on the public website.</p>
      </div>

      {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

      {loading ? <div className="rounded-2xl border border-tn-border bg-white p-8 text-center text-sm text-tn-muted">Loading policies…</div> : (
        <div className="grid min-w-0 gap-6 xl:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="min-w-0 rounded-2xl border border-tn-border bg-white p-3">
            <h3 className="px-3 py-2 text-sm font-bold text-tn-blue-deep">Policy pages</h3>
            <div className="grid gap-1">
              {policies.map((policy) => <button type="button" key={policy.slug} onClick={() => setSelectedSlug(policy.slug)} className={`flex min-w-0 items-start justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold ${policy.slug === selectedSlug ? "bg-tn-blue text-white" : "text-tn-ink hover:bg-tn-bg"}`}><span className="flex min-w-0 items-start gap-2"><FileText size={16} className="mt-0.5 shrink-0" /> <span className="min-w-0 whitespace-normal break-words leading-5">{policy.title}</span></span><span className={`shrink-0 pt-0.5 text-[10px] ${policy.slug === selectedSlug ? "text-white/80" : policy.published ? "text-emerald-700" : "text-tn-muted"}`}>{policy.published ? "Live" : "Draft"}</span></button>)}
            </div>
          </aside>

          <div className="grid min-w-0 gap-6">
            {selected && form && <form onSubmit={savePolicy} className="rounded-2xl border border-tn-border bg-white p-5 shadow-sm">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-lg font-bold text-tn-blue-deep">Edit {selected.title}</h3><p className="mt-1 text-xs text-tn-muted">Public URL: /policies/{selected.slug}</p></div><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={form.published} onChange={(event) => setForm((current) => ({ ...current, published: event.target.checked }))} /> Published</label></div>
              <label className="grid gap-1.5 text-sm font-semibold">Title<input className={input} maxLength={120} value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} required /></label>
              <label className="mt-4 grid gap-1.5 text-sm font-semibold">Policy content<textarea className={`${input} min-h-[420px] resize-y leading-6`} value={form.content} onChange={(event) => setForm((current) => ({ ...current, content: event.target.value }))} required /></label>
              <button type="submit" disabled={saving} className="tn-btn tn-btn-primary mt-4 inline-flex items-center gap-2 disabled:opacity-60"><Save size={16} />{saving ? "Saving…" : "Save Policy"}</button>
            </form>}

            <form onSubmit={createPolicy} className="rounded-2xl border border-dashed border-tn-border bg-white p-5">
              <h3 className="text-base font-bold text-tn-blue-deep">Add another policy</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2"><input className={input} placeholder="slug, e.g. accessibility-policy" value={newPolicy.slug} onChange={(event) => setNewPolicy((current) => ({ ...current, slug: event.target.value }))} required /><input className={input} placeholder="Policy title" value={newPolicy.title} onChange={(event) => setNewPolicy((current) => ({ ...current, title: event.target.value }))} required /></div>
              <textarea className={`${input} mt-3 min-h-32 resize-y`} placeholder="Policy content" value={newPolicy.content} onChange={(event) => setNewPolicy((current) => ({ ...current, content: event.target.value }))} required />
              <label className="mt-3 flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={newPolicy.published} onChange={(event) => setNewPolicy((current) => ({ ...current, published: event.target.checked }))} /> Publish immediately</label>
              <button type="submit" disabled={saving} className="tn-btn tn-btn-outline mt-4 disabled:opacity-60">Create Policy</button>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
