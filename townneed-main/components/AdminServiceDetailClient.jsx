"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { apiJson } from "@/lib/api";

function VendorStatusPill({ status }) {
  const tone =
    status === "busy"
      ? "border-tn-amber-tint bg-tn-amber-tint text-tn-amber"
      : status === "offline"
        ? "border-tn-border bg-white text-tn-muted"
        : "border-tn-green-tint-2 bg-tn-green-tint text-tn-green-deep";

  return <span className={`inline-flex rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold ${tone}`}>{status === "busy" ? "Busy" : status === "offline" ? "Offline" : "Online"}</span>;
}

function ServiceStatusPill({ status }) {
  const tone = status === "inactive" ? "border-tn-border bg-white text-tn-muted" : "border-tn-green-tint-2 bg-tn-green-tint text-tn-green-deep";
  return <span className={`inline-flex rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold ${tone}`}>{status === "inactive" ? "Inactive" : "Active"}</span>;
}

export function AdminServiceDetailClient({ serviceId }) {
  const [service, setService] = useState(null);
  const [vendor, setVendor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError("");

      try {
        const serviceResult = await apiJson(`/api/v1/admin/services/${serviceId}`);
        if (!active) return;
        setService(serviceResult.data);

        if (serviceResult.data?.vendorId) {
          try {
            const vendorResult = await apiJson(`/api/v1/admin/vendors/${serviceResult.data.vendorId}`);
            if (active) setVendor(vendorResult.data);
          } catch (_vendorError) {
            // Vendor lookup is best-effort for this view; leave vendor unset on failure.
          }
        }
      } catch (loadError) {
        if (active) setError(loadError?.message || "Unable to load service.");
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [serviceId]);

  return (
    <AdminShell
      title="Service details"
      active="/admin/services"
      action={
        <Link href="/admin/services" className="tn-btn tn-btn-ghost py-2 text-[13px]">
          Back to services
        </Link>
      }
    >
      {loading ? (
        <div className="rounded-[14px] border border-tn-border bg-tn-surface px-4 py-8 text-center text-[13px] text-tn-muted">Loading service...</div>
      ) : error ? (
        <div className="rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">{error}</div>
      ) : !service ? (
        <div className="rounded-[14px] border border-tn-border bg-tn-surface px-4 py-8 text-center text-[13px] text-tn-muted">Service not found.</div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
          <div className="rounded-[18px] border border-tn-border bg-tn-surface p-5">
            <div className="mx-auto h-[140px] w-[140px] overflow-hidden rounded-[18px] bg-tn-blue-tint">
              {service.image ? (
                <img src={service.image} alt={service.name} className="h-full w-full object-cover" />
              ) : (
                <div className="grid h-full w-full place-items-center font-mono text-[13px] font-semibold text-tn-blue-deep">No image</div>
              )}
            </div>
            <h2 className="mt-4 text-center text-[19px] font-bold text-tn-blue-deep">{service.name}</h2>
            <div className="mt-2 flex justify-center">
              <ServiceStatusPill status={service.status} />
            </div>
          </div>

          <div className="space-y-5">
            <div className="rounded-[18px] border border-tn-border bg-tn-surface p-5">
              <h3 className="text-[15px] font-bold text-tn-blue-deep">Service information</h3>
              <div className="mt-3 grid gap-3 text-[13.5px] sm:grid-cols-2">
                <div>
                  <div className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-tn-faint">Category</div>
                  <div className="mt-0.5 font-semibold text-tn-ink">{service.categoryLabel}</div>
                </div>
                <div>
                  <div className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-tn-faint">Subcategories</div>
                  <div className="mt-0.5 font-semibold text-tn-ink">
                    {service.subcategoryLabels?.length ? service.subcategoryLabels.join(", ") : "-"}
                  </div>
                </div>
              </div>
              <div className="mt-4">
                <div className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-tn-faint">Description</div>
                <p className="mt-1 text-[13.5px] leading-relaxed text-tn-ink">{service.description || "No description added."}</p>
              </div>
            </div>

            <div className="rounded-[18px] border border-tn-border bg-tn-surface p-5">
              <h3 className="text-[15px] font-bold text-tn-blue-deep">Vendor</h3>
              {vendor ? (
                <div className="mt-3 flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-tn-blue-tint">
                      {vendor.image ? (
                        <img src={vendor.image} alt={vendor.name} className="h-full w-full object-cover" />
                      ) : (
                        <div className="grid h-full w-full place-items-center font-mono text-[11px] font-bold text-tn-blue-deep">
                          {vendor.badge || vendor.name?.slice(0, 2).toUpperCase() || "VN"}
                        </div>
                      )}
                    </div>
                    <Link href={`/admin/vendors/${vendor.id}`} className="min-w-0 truncate font-semibold text-tn-ink hover:text-tn-blue-deep">
                      {vendor.name}
                    </Link>
                  </div>
                  <VendorStatusPill status={vendor.status} />
                </div>
              ) : (
                <p className="mt-3 text-[13px] text-tn-muted">Vendor #{service.vendorId} ({service.vendorName || "unknown"}) could not be loaded.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
