"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { VendorModal } from "@/components/admin/VendorModal";
import { apiJson } from "@/lib/api";

function formatMoney(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return "Rs 0";
  }

  return `Rs ${parsed.toLocaleString("en-IN")}`;
}

function formatVendorCount(count) {
  return String(Number.isFinite(Number(count)) ? count : 0);
}

function StatusPill({ status }) {
  const tone =
    status === "busy"
      ? "border-tn-amber-tint bg-tn-amber-tint text-tn-amber"
      : status === "offline"
        ? "border-tn-border bg-white text-tn-muted"
        : "border-tn-green-tint-2 bg-tn-green-tint text-tn-green-deep";

  return <span className={`inline-flex rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold ${tone}`}>{status === "busy" ? "Busy" : status === "offline" ? "Offline" : "Online"}</span>;
}

export function AdminVendorsClient() {
  const [vendors, setVendors] = useState([]);
  const [serviceCities, setServiceCities] = useState([]);
  const [summary, setSummary] = useState({
    online: 0,
    busy: 0,
    total: 0,
    averageRating: "0.0",
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [cityFilter, setCityFilter] = useState("all");
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [modalOpen, setModalOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const loadVendors = async () => {
    setLoading(true);
    try {
      const [result, citiesResult] = await Promise.all([
        apiJson("/api/v1/admin/vendors"),
        apiJson("/api/v1/cities"),
      ]);
      setVendors(Array.isArray(result.data) ? result.data : []);
      setServiceCities(Array.isArray(citiesResult.data) ? citiesResult.data : []);
      setSummary(result.summary || summary);
      setError("");
    } catch (loadError) {
      setError(loadError?.message || "Unable to load vendors.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadVendors();
  }, []);

  const filteredVendors = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return vendors.filter((vendor) => {
      const matchesQuery =
        !normalizedQuery ||
        [vendor.name, vendor.category, vendor.zone, vendor.badge]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(normalizedQuery));
      const matchesStatus = statusFilter === "all" || vendor.status === statusFilter;
      const matchesCity = cityFilter === "all" || String(vendor.city || "").toLowerCase() === cityFilter.toLowerCase();

      return matchesQuery && matchesStatus && matchesCity;
    });
  }, [vendors, query, statusFilter, cityFilter]);

  const cities = useMemo(() => Array.from(new Set([...serviceCities, ...vendors.map((vendor) => String(vendor.city || "").trim())].filter(Boolean)))
    .sort((a, b) => a.localeCompare(b)), [vendors, serviceCities]);
  const totalPages = Math.max(1, Math.ceil(filteredVendors.length / pageSize));
  const visibleVendors = useMemo(() => filteredVendors.slice((page - 1) * pageSize, page * pageSize), [filteredVendors, page]);

  useEffect(() => {
    setPage(1);
  }, [query, statusFilter, cityFilter]);

  useEffect(() => {
    setPage((current) => Math.min(current, totalPages));
  }, [totalPages]);

  const openCreateModal = () => {
    setEditingVendor(null);
    setModalOpen(true);
  };

  const openEditModal = (vendor) => {
    setEditingVendor(vendor);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingVendor(null);
  };

  const handleSaved = async ({ warning } = {}) => {
    setModalOpen(false);
    setEditingVendor(null);
    await loadVendors();
    if (warning) {
      setError(warning);
    }
  };

  const deleteVendor = async (vendor) => {
    const confirmed = window.confirm(`Delete ${vendor.name}? This cannot be undone.`);
    if (!confirmed) {
      return;
    }

    setDeletingId(vendor.id);
    setError("");

    try {
      await apiJson(`/api/v1/admin/vendors/${vendor.id}`, {
        method: "DELETE",
      });
      await loadVendors();
    } catch (deleteError) {
      setError(deleteError?.message || "Unable to delete vendor.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <AdminShell
      title="Vendors"
      active="/admin/vendors"
      action={
        <button type="button" onClick={openCreateModal} className="tn-btn tn-btn-primary py-2 text-[13px]">
          + Add vendor
        </button>
      }
    >
      <div className="mb-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {[
          [formatVendorCount(summary.online), "Online now", "good"],
          [formatVendorCount(summary.busy), "Busy on a job", "warn"],
          [formatVendorCount(summary.total), "Total active vendors"],
          [`${summary.averageRating ?? "0.0"}/5`, "Avg. rating (30 days)"],
        ].map(([value, label, tone]) => (
          <div key={label} className="rounded-[14px] border border-tn-border bg-tn-surface px-4 py-3.5">
            <b className={`block font-mono text-[22px] ${tone === "good" ? "text-tn-green-deep" : tone === "warn" ? "text-tn-amber" : "text-tn-blue-deep"}`}>{value}</b>
            <span className="text-[12px] font-semibold text-tn-muted">{label}</span>
          </div>
        ))}
      </div>

      <div className="mb-5 flex flex-wrap gap-3">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search vendors, zones, badges..."
          className="min-w-[240px] flex-1 rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
        />
        <select value={cityFilter} onChange={(event) => setCityFilter(event.target.value)} aria-label="Filter vendors by city"
          className="min-w-[180px] rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none focus:border-tn-blue">
          <option value="all">All cities</option>
          {cities.map((city) => <option value={city} key={city}>{city}</option>)}
        </select>
        <div className="flex flex-wrap gap-2">
          {[
            ["all", "All"],
            ["online", "Online"],
            ["busy", "Busy"],
            ["offline", "Offline"],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setStatusFilter(value)}
              className={`tn-chip ${statusFilter === value ? "bg-tn-blue text-white hover:bg-tn-blue" : ""}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error ? <div className="mb-5 rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">{error}</div> : null}

      <div className="overflow-hidden rounded-[14px] border border-tn-border bg-tn-surface">
        <div className="border-b border-tn-border bg-[#F8F9F6] px-4 py-3 text-[12px] font-bold uppercase tracking-[0.04em] text-tn-faint">
          {loading ? "Loading vendors..." : `${filteredVendors.length} vendors shown`}
        </div>
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-[#F8F9F6] text-left text-[11.5px] font-bold uppercase tracking-[0.04em] text-tn-faint">
              {["Vendor", "Category", "Zone", "Rating", "Jobs", "Price", "MRP", "Status", "Actions"].map((heading) => (
                <th key={heading} className="border-b border-tn-border px-4 py-3.5">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="px-4 py-8 text-[13px] text-tn-muted" colSpan={9}>
                  Loading vendor records...
                </td>
              </tr>
            ) : filteredVendors.length === 0 ? (
              <tr>
                <td className="px-4 py-8 text-[13px] text-tn-muted" colSpan={9}>
                  No vendors match your filters.
                </td>
              </tr>
            ) : (
              visibleVendors.map((vendor) => (
                <tr key={vendor.id} className="border-b border-tn-border last:border-b-0">
                  <td className="px-4 py-3.5 text-[13.5px] font-semibold">
                    <Link href={`/admin/vendors/${vendor.id}`} className="flex items-center gap-3 hover:text-tn-blue-deep">
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-tn-blue-tint">
                        {vendor.image ? (
                          <img src={vendor.image} alt={vendor.name} className="h-full w-full object-cover" />
                        ) : (
                          <div className="grid h-full w-full place-items-center font-mono text-[12px] font-bold text-tn-blue-deep">
                            {vendor.badge || vendor.name?.slice(0, 2).toUpperCase() || "VN"}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate">{vendor.name}</div>
                        <div className="truncate text-[12px] font-normal text-tn-muted">{vendor.distanceKm} km away</div>
                      </div>
                    </Link>
                  </td>
                  <td className="px-4 py-3.5 text-[13.5px]">
                    <div className="font-semibold text-tn-ink">{vendor.category}</div>
                    {Array.isArray(vendor.subcategories) && vendor.subcategories.length > 0 ? (
                      <div className="mt-1 text-[12px] text-tn-muted">{vendor.subcategories.join(", ")}</div>
                    ) : (
                      <div className="mt-1 text-[12px] text-tn-muted">No subcategories</div>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-[13.5px]">{vendor.zone}</td>
                  <td className="px-4 py-3.5 text-[13.5px] font-semibold text-tn-blue-deep">★ {Number(vendor.rating).toFixed(1)}</td>
                  <td className="px-4 py-3.5 text-[13.5px]">{vendor.jobs}</td>
                  <td className="px-4 py-3.5 text-[13.5px]">{formatMoney(vendor.price)}</td>
                  <td className="px-4 py-3.5 text-[13.5px] text-tn-muted">{vendor.mrp != null ? formatMoney(vendor.mrp) : "-"}</td>
                  <td className="px-4 py-3.5 text-[13.5px]">
                    <StatusPill status={vendor.status} />
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap gap-2">
                      <Link href={`/admin/vendors/${vendor.id}`} className="tn-btn tn-btn-ghost py-2 text-[13px]">
                        View
                      </Link>
                      <button type="button" onClick={() => openEditModal(vendor)} className="tn-btn tn-btn-ghost py-2 text-[13px]">
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteVendor(vendor)}
                        disabled={deletingId === vendor.id}
                        className="rounded-full border border-red-200 bg-white px-3 py-2 text-[13px] font-semibold text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-70"
                      >
                        {deletingId === vendor.id ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {!loading && filteredVendors.length > 0 && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[13px] text-tn-muted">
        <span>Showing {(page - 1) * pageSize + 1}-{Math.min(page * pageSize, filteredVendors.length)} of {filteredVendors.length}</span>
        <div className="flex items-center gap-2">
          <button type="button" className="tn-btn tn-btn-ghost py-2 text-[13px]" disabled={page === 1} onClick={() => setPage((current) => current - 1)}>Previous</button>
          <span className="font-semibold text-tn-blue-deep">Page {page} of {totalPages}</span>
          <button type="button" className="tn-btn tn-btn-ghost py-2 text-[13px]" disabled={page === totalPages} onClick={() => setPage((current) => current + 1)}>Next</button>
        </div>
      </div>}

      <VendorModal open={modalOpen} editingVendor={editingVendor} onClose={closeModal} onSaved={handleSaved} />
    </AdminShell>
  );
}
