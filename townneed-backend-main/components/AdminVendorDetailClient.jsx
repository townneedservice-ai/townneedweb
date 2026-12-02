"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { VendorModal } from "@/components/admin/VendorModal";
import { apiJson } from "@/lib/api";

function StatusPill({ status }) {
  const tone =
    status === "busy"
      ? "border-tn-amber-tint bg-tn-amber-tint text-tn-amber"
      : status === "offline"
        ? "border-tn-border bg-white text-tn-muted"
        : "border-tn-green-tint-2 bg-tn-green-tint text-tn-green-deep";

  return <span className={`inline-flex rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold ${tone}`}>{status === "busy" ? "Busy" : status === "offline" ? "Offline" : "Online"}</span>;
}

export function AdminVendorDetailClient({ vendorId }) {
  const [vendor, setVendor] = useState(null);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editOpen, setEditOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");

    try {
      const vendorResult = await apiJson(`/api/v1/admin/vendors/${vendorId}`);
      setVendor(vendorResult.data);
    } catch (loadError) {
      setError(loadError?.message || "Unable to load vendor details.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendorId]);

  return (
    <AdminShell
      title="Vendor details"
      active="/admin/vendors"
      action={
        <Link href="/admin/vendors" className="tn-btn tn-btn-ghost py-2 text-[13px]">
          Back to vendors
        </Link>
      }
    >
      {loading ? (
        <div className="rounded-[14px] border border-tn-border bg-tn-surface px-4 py-8 text-center text-[13px] text-tn-muted">Loading vendor...</div>
      ) : error ? (
        <div className="rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">{error}</div>
      ) : !vendor ? (
        <div className="rounded-[14px] border border-tn-border bg-tn-surface px-4 py-8 text-center text-[13px] text-tn-muted">Vendor not found.</div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
          <div className="rounded-[18px] border border-tn-border bg-tn-surface p-5">
            <div className="mx-auto h-[120px] w-[120px] overflow-hidden rounded-[18px] bg-tn-blue-tint">
              {vendor.image ? (
                <img src={vendor.image} alt={vendor.name} className="h-full w-full object-cover" />
              ) : (
                <div className="grid h-full w-full place-items-center font-mono text-[20px] font-bold text-tn-blue-deep">
                  {vendor.badge || vendor.name?.slice(0, 2).toUpperCase() || "VN"}
                </div>
              )}
            </div>
            <h2 className="mt-4 text-center text-[19px] font-bold text-tn-blue-deep">{vendor.name}</h2>
            <div className="mt-2 flex justify-center">
              <StatusPill status={vendor.status} />
            </div>
            <button type="button" onClick={() => setEditOpen(true)} className="tn-btn tn-btn-primary mt-4 w-full py-2 text-[13px]">
              Edit vendor
            </button>

            <div className="mt-5 space-y-3 border-t border-dashed border-tn-border pt-4 text-[13px]">
              <div className="flex justify-between gap-2">
                <span className="text-tn-muted">Category</span>
                <span className="text-right font-semibold text-tn-ink">{vendor.category}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-tn-muted">Zone</span>
                <span className="text-right font-semibold text-tn-ink">{vendor.zone || "-"}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-tn-muted">Rating</span>
                <span className="text-right font-semibold text-tn-ink">★ {Number(vendor.rating).toFixed(1)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-tn-muted">Jobs completed</span>
                <span className="text-right font-semibold text-tn-ink">{vendor.jobs}</span>
              </div>
            </div>
          </div>

          <div className="space-y-5">
            <div className="rounded-[18px] border border-tn-border bg-tn-surface p-5">
              <h3 className="text-[15px] font-bold text-tn-blue-deep">Contact &amp; profile</h3>
              <div className="mt-3 grid gap-3 text-[13.5px] sm:grid-cols-2">
                <div>
                  <div className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-tn-faint">Mobile number</div>
                  <div className="mt-0.5 font-semibold text-tn-ink">{vendor.mobileNumber || "Not added"}</div>
                </div>
                <div>
                  <div className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-tn-faint">WhatsApp number</div>
                  <div className="mt-0.5 font-semibold text-tn-ink">{vendor.whatsappNumber || "Not added"}</div>
                </div>
                <div>
                  <div className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-tn-faint">Email</div>
                  <div className="mt-0.5 font-semibold text-tn-ink">{vendor.email || "Not added"}</div>
                </div>
                <div>
                  <div className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-tn-faint">Availability</div>
                  <div className="mt-0.5 font-semibold text-tn-ink capitalize">{vendor.availabilityStatus || "available"}</div>
                </div>
                <div>
                  <div className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-tn-faint">Service area</div>
                  <div className="mt-0.5 font-semibold text-tn-ink">{vendor.serviceArea || "Not added"}</div>
                </div>
                <div>
                  <div className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-tn-faint">Address</div>
                  <div className="mt-0.5 font-semibold text-tn-ink">{vendor.address || "Not added"}</div>
                </div>
              </div>
            </div>

            <div className="rounded-[18px] border border-tn-border bg-tn-surface p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-bold text-tn-blue-deep">Services Provided</h3>
                <Link href="/admin/services" className="text-[12.5px] font-semibold text-tn-blue-deep hover:underline">
                  Manage services
                </Link>
              </div>

              {services.length === 0 ? (
                <p className="mt-3 text-[13px] text-tn-muted">No services have been created for this vendor yet.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {services.map((service) => (
                    <li key={service.id} className="flex items-center justify-between gap-3 rounded-[12px] border border-tn-border bg-white px-4 py-3">
                      <div className="min-w-0">
                        <Link href={`/admin/services/${service.id}`} className="truncate font-semibold text-tn-ink hover:text-tn-blue-deep">
                          ✓ {service.name}
                        </Link>
                        <div className="mt-0.5 text-[12px] text-tn-muted">
                          {service.categoryLabel}
                          {service.subcategoryLabel ? ` • ${service.subcategoryLabel}` : ""}
                        </div>
                      </div>
                      <span className={`shrink-0 rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold ${service.status === "inactive" ? "border-tn-border bg-white text-tn-muted" : "border-tn-green-tint-2 bg-tn-green-tint text-tn-green-deep"}`}>
                        {service.status === "inactive" ? "Inactive" : "Active"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      <VendorModal
        open={editOpen}
        editingVendor={vendor}
        onClose={() => setEditOpen(false)}
        onSaved={async () => {
          setEditOpen(false);
          await load();
        }}
      />
    </AdminShell>
  );
}
