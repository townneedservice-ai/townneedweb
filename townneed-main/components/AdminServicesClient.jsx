"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { ImageUploadBox, SubcategoryDropdown, VendorModal, validateImageFile } from "@/components/admin/VendorModal";
import { useCategoryCatalog } from "@/components/admin/useCategoryCatalog";
import { apiJson, apiUpload } from "@/lib/api";

const STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

const EMPTY_SERVICE_FORM = {
  categoryId: "",
  categoryLabel: "",
  subcategoryLabels: [],
  vendorId: "",
  vendorName: "",
  vendorCity: "",
  name: "",
  description: "",
  image: "",
  imageFile: null,
  imagePreview: "",
  imageError: "",
  imageUploading: false,
  imageUploadPercent: 0,
  price: "",
  mrp: "",
  status: "active",
};

function StatusPill({ status }) {
  const tone = status === "inactive" ? "border-tn-border bg-white text-tn-muted" : "border-tn-green-tint-2 bg-tn-green-tint text-tn-green-deep";
  return <span className={`inline-flex rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold ${tone}`}>{status === "inactive" ? "Inactive" : "Active"}</span>;
}

function VendorPicker({ categoryLabel, subcategoryLabels, vendorId, vendorName, onSelect, onCreateVendor }) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);

    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        if (categoryLabel) params.set("category", categoryLabel);
        if (search.trim()) params.set("search", search.trim());

        const result = await apiJson(`/api/v1/vendors?${params.toString()}`);
        const allVendors = (Array.isArray(result.data) ? result.data : []).filter((vendor) => !["transport", "transport services"].includes(String(vendor.category || "").trim().toLowerCase()));
        const matched =
          subcategoryLabels.length === 0
            ? allVendors
            : allVendors.filter((vendor) => (vendor.subcategories || []).some((label) => subcategoryLabels.includes(label)));
        if (active) setVendors(matched);
      } catch (_error) {
        if (active) setVendors([]);
      } finally {
        if (active) setLoading(false);
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [categoryLabel, subcategoryLabels, search]);

  const disabled = false;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between gap-3 rounded-[12px] border border-tn-border bg-white px-4 py-3 text-left text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue disabled:cursor-not-allowed disabled:bg-tn-surface"
      >
        <span className="min-w-0 flex-1 truncate">{vendorName || "Select vendor"}</span>
        <span className="shrink-0 text-[12px] font-semibold text-tn-muted">Change</span>
      </button>

      {open && !disabled ? (
        <div className="absolute left-0 right-0 top-full z-30 mt-2 max-h-[320px] overflow-hidden rounded-[14px] border border-tn-border bg-white shadow-[0_18px_50px_rgba(13,42,74,0.16)]">
          <div className="border-b border-tn-border p-2">
            <input
              autoFocus
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search vendor..."
              className="w-full rounded-[10px] border border-tn-border bg-tn-surface px-3 py-2 text-[13.5px] outline-none focus:border-tn-blue"
            />
          </div>
          <div className="max-h-[220px] overflow-auto p-1.5">
            {loading ? (
              <div className="px-3 py-3 text-[13px] text-tn-muted">Searching vendors...</div>
            ) : vendors.length === 0 ? (
              <div className="px-3 py-3">
                <p className="text-[13px] text-tn-muted">No vendors available.</p>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onCreateVendor();
                  }}
                  className="mt-2 w-full rounded-[10px] border border-dashed border-tn-blue/40 px-3 py-2 text-[12.5px] font-semibold text-tn-blue-deep hover:bg-tn-blue-tint/30"
                >
                  + Create Vendor
                </button>
              </div>
            ) : (
              vendors.map((vendor) => (
                <button
                  key={vendor.id}
                  type="button"
                  onClick={() => {
                    onSelect(vendor);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-[10px] px-3 py-2.5 text-left text-[13.5px] hover:bg-tn-surface ${
                    String(vendor.id) === String(vendorId) ? "bg-tn-blue-tint/50 font-semibold text-tn-blue-deep" : "text-tn-ink"
                  }`}
                >
                  <span className="min-w-0 truncate">{vendor.name}</span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${vendor.statusTone === "on" ? "bg-tn-green-tint text-tn-green-deep" : vendor.statusTone === "busy" ? "bg-tn-amber-tint text-tn-amber" : "bg-tn-surface text-tn-muted"}`}>
                    {vendor.status}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ServiceModal({ open, editingService, onClose, onSaved }) {
  const catalog = useCategoryCatalog();
  const [form, setForm] = useState(EMPTY_SERVICE_FORM);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [vendorModalOpen, setVendorModalOpen] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (editingService) {
      setForm({
        categoryId: editingService.categoryId != null ? String(editingService.categoryId) : "",
        categoryLabel: editingService.categoryLabel || "",
        subcategoryLabels: Array.isArray(editingService.subcategoryLabels) ? editingService.subcategoryLabels : [],
        vendorId: editingService.vendorId != null ? String(editingService.vendorId) : "",
        vendorName: editingService.vendorName || "",
        vendorCity: editingService.city || "",
        name: editingService.name || "",
        description: editingService.description || "",
        image: editingService.image || "",
        imageFile: null,
        imagePreview: editingService.image || "",
        imageError: "",
        imageUploading: false,
        imageUploadPercent: 0,
        price: editingService.price != null ? String(editingService.price) : "",
        mrp: editingService.mrp != null ? String(editingService.mrp) : "",
        status: editingService.status || "active",
      });
    } else {
      setForm(EMPTY_SERVICE_FORM);
    }
    setActionError("");
  }, [open, editingService]);

  const categoryOptions = catalog.categories.filter((option) => !["transport", "transport services"].includes(String(option.label || "").trim().toLowerCase()));
  const selectedCategory = categoryOptions.find((item) => String(item.id) === String(form.categoryId)) || null;
  const subcategoryOptions = useMemo(
    () => catalog.subcategories.filter((item) => item.parentId === selectedCategory?.id),
    [catalog.subcategories, selectedCategory?.id]
  );

  if (!open) return null;

  const handleCategoryChange = (event) => {
    const category = categoryOptions.find((item) => String(item.id) === event.target.value) || null;
    setForm((current) => ({
      ...current,
      categoryId: category ? String(category.id) : "",
      categoryLabel: category ? category.label : "",
      subcategoryLabels: [],
      vendorId: "",
      vendorName: "",
      vendorCity: "",
    }));
  };

  const handleSubcategoriesChange = (nextLabels) => {
    setForm((current) => ({
      ...current,
      subcategoryLabels: nextLabels,
      vendorId: "",
      vendorName: "",
      vendorCity: "",
    }));
  };

  const handleVendorSelect = (vendor) => {
    const category = categoryOptions.find((item) => item.label.toLowerCase() === String(vendor.category || "").toLowerCase()) || null;
    const vendorSubcategories = Array.isArray(vendor.subcategories) ? vendor.subcategories : [];
    const nextSubcategories = category
      ? catalog.subcategories.filter((item) => item.parentId === category.id && vendorSubcategories.some((label) => label.toLowerCase() === item.label.toLowerCase())).map((item) => item.label)
      : vendorSubcategories;
    setForm((current) => ({ ...current, vendorId: String(vendor.id), vendorName: vendor.name, vendorCity: vendor.city || "", categoryId: category ? String(category.id) : "", categoryLabel: category?.label || vendor.category || "", subcategoryLabels: nextSubcategories }));
  };

  const handleImageSelect = (file) => {
    const validationError = validateImageFile(file);
    if (validationError) {
      setForm((current) => ({ ...current, imageError: validationError }));
      return;
    }
    setForm((current) => {
      if (current.imagePreview && current.imagePreview.startsWith("blob:")) URL.revokeObjectURL(current.imagePreview);
      return { ...current, imageFile: file, imagePreview: URL.createObjectURL(file), imageError: "" };
    });
  };

  const handleImageRemove = () => {
    setForm((current) => {
      if (current.imagePreview && current.imagePreview.startsWith("blob:")) URL.revokeObjectURL(current.imagePreview);
      return { ...current, image: "", imageFile: null, imagePreview: "", imageError: "" };
    });
  };

  const handleClose = () => {
    if (saving) return;
    if (form.imagePreview && form.imagePreview.startsWith("blob:")) URL.revokeObjectURL(form.imagePreview);
    onClose();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.name.trim()) {
      setActionError("Service name is required.");
      return;
    }
    if (!form.categoryId) {
      setActionError("Category is required.");
      return;
    }
    if (subcategoryOptions.length > 0 && form.subcategoryLabels.length === 0) {
      setActionError("At least one subcategory is required for this category.");
      return;
    }
    if (!form.vendorId) {
      setActionError("Please select a vendor for this service.");
      return;
    }
    if (!form.vendorCity && String(editingService?.vendorId) !== form.vendorId) {
      setActionError("Assign a service city to this vendor first.");
      return;
    }
    if (form.price.trim() !== "" && Number(form.price) < 0) {
      setActionError("Price must be 0 or greater.");
      return;
    }

    setSaving(true);
    setActionError("");

    let imageUrl = form.image || "";

    try {
      if (form.imageFile) {
        setForm((current) => ({ ...current, imageUploading: true, imageUploadPercent: 0 }));
        try {
          const result = await apiUpload("/api/v1/admin/uploads", form.imageFile, {
            onProgress: (percent) => setForm((current) => ({ ...current, imageUploadPercent: percent })),
          });
          imageUrl = result?.url || imageUrl;
        } catch (uploadError) {
          if (uploadError?.status !== 404) {
            throw new Error(uploadError?.message || "Unable to upload service image.");
          }
        } finally {
          setForm((current) => ({ ...current, imageUploading: false }));
        }
      }

      const payload = {
        name: form.name.trim(),
        categoryId: form.categoryId,
        categoryLabel: form.categoryLabel,
        subcategoryLabels: form.subcategoryLabels,
        vendorId: form.vendorId,
        vendorName: form.vendorName,
        description: form.description.trim(),
        image: imageUrl,
        ...(form.price.trim() !== "" ? { price: Number(form.price) } : { price: null }),
        ...(form.mrp.trim() !== "" ? { mrp: Number(form.mrp) } : { mrp: null }),
        status: form.status,
      };

      const endpoint = editingService ? `/api/v1/admin/services/${editingService.id}` : "/api/v1/admin/services";
      const method = editingService ? "PATCH" : "POST";

      await apiJson(endpoint, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });

      onSaved();
    } catch (saveError) {
      setActionError(saveError?.message || "Unable to save service.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-tn-blue-deep/35 p-4 backdrop-blur-[2px]">
      <div className="max-h-[92vh] w-full max-w-[680px] overflow-y-auto rounded-[24px] border border-tn-border bg-white p-6 shadow-[0_28px_80px_rgba(13,42,74,0.2)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[12px] font-semibold uppercase tracking-[0.08em] text-tn-green-deep">
              {editingService ? "Update service" : "Create service"}
            </div>
            <h3 className="mt-1 text-[22px] font-bold text-tn-blue-deep">{editingService ? "Edit service" : "Create a new service"}</h3>
          </div>
          <button type="button" onClick={handleClose} className="rounded-full border border-tn-border px-3 py-1 text-[18px] leading-none text-tn-muted hover:bg-tn-surface">
            x
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-2 block text-[13px] font-semibold text-tn-ink">
              Select Vendor <span className="text-red-600">*</span>
            </label>
            <VendorPicker
              categoryLabel={form.categoryLabel}
              subcategoryLabels={form.subcategoryLabels}
              vendorId={form.vendorId}
              vendorName={form.vendorName}
              onSelect={handleVendorSelect}
              onCreateVendor={() => setVendorModalOpen(true)}
            />
            <div className="mt-2 text-[12px] text-tn-muted">Select a vendor first. Category, subcategories and city will be filled automatically.</div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-[13px] font-semibold text-tn-ink">
                Category <span className="text-red-600">*</span>
              </label>
              <select
                value={form.categoryId}
                onChange={handleCategoryChange}
                disabled={!form.vendorId}
                className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                required
              >
                <option value="" disabled>
                  Select category
                </option>
                {categoryOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-2 block text-[13px] font-semibold text-tn-ink">
                Subcategory {subcategoryOptions.length > 0 ? <span className="text-red-600">*</span> : <span className="text-tn-muted">(none for this category)</span>}
              </label>
              <SubcategoryDropdown
                value={form.subcategoryLabels}
                onChange={handleSubcategoriesChange}
                options={subcategoryOptions}
                disabled={!form.vendorId || !form.categoryId || subcategoryOptions.length === 0}
              />
            </div>
          </div>

          <div>
            <label htmlFor="service-city" className="mb-2 block text-[13px] font-semibold text-tn-ink">Service city</label>
            <input
              id="service-city"
              value={form.vendorCity}
              placeholder={form.vendorId ? "Vendor city unassigned" : "Select a vendor to see the city"}
              readOnly
              className="w-full rounded-[12px] border border-tn-border bg-tn-surface px-4 py-3 text-[14px] text-tn-ink"
            />
          </div>

          <div className="flex gap-4">
            <ImageUploadBox
              label="Service image"
              required={false}
              previewUrl={form.imagePreview}
              error={form.imageError}
              uploading={form.imageUploading}
              uploadPercent={form.imageUploadPercent}
              onSelect={handleImageSelect}
              onRemove={handleImageRemove}
            />
            <div className="flex-1 space-y-4">
              <div>
                <label className="mb-2 block text-[13px] font-semibold text-tn-ink">
                  Service name <span className="text-red-600">*</span>
                </label>
                <input
                  value={form.name}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                  className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                  placeholder="Pipe Leakage Repair"
                />
              </div>
              <div>
                <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Status</label>
                <select
                  value={form.status}
                  onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))}
                  className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Price (optional)</label>
              <input
                type="number"
                min="0"
                value={form.price}
                onChange={(event) => setForm((current) => ({ ...current, price: event.target.value }))}
                className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                placeholder="399"
              />
            </div>
            <div>
              <label className="mb-2 block text-[13px] font-semibold text-tn-ink">MRP / Original price (optional)</label>
              <input
                type="number"
                min="0"
                value={form.mrp}
                onChange={(event) => setForm((current) => ({ ...current, mrp: event.target.value }))}
                className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                placeholder="499"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Service description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
              className="w-full resize-none rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
              placeholder="Describe what this service covers..."
            />
          </div>

          {actionError ? <div className="rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">{actionError}</div> : null}

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={handleClose} disabled={saving} className="tn-btn tn-btn-ghost flex-1 disabled:cursor-not-allowed disabled:opacity-70">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="tn-btn tn-btn-primary flex-1 disabled:cursor-not-allowed disabled:opacity-70">
              {form.imageUploading ? `Uploading image... ${form.imageUploadPercent}%` : saving ? "Saving..." : editingService ? "Save changes" : "Create Service"}
            </button>
          </div>
        </form>
      </div>

      <VendorModal
        open={vendorModalOpen}
        editingVendor={null}
        onClose={() => setVendorModalOpen(false)}
        onSaved={({ vendor } = {}) => {
          setVendorModalOpen(false);
          if (vendor?.id) {
            handleVendorSelect(vendor);
          }
        }}
      />
    </div>
  );
}

export function AdminServicesClient() {
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingService, setEditingService] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const loadServices = async () => {
    setLoading(true);
    try {
      const result = await apiJson("/api/v1/admin/services");
      setServices(Array.isArray(result.data) ? result.data : []);
      setError("");
    } catch (loadError) {
      setError(loadError?.message || "Unable to load services.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadServices();
  }, []);

  const filteredServices = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return services.filter((service) => {
      const matchesQuery =
        !normalizedQuery ||
        [service.name, service.vendorName, service.categoryLabel, service.city, ...(service.subcategoryLabels || [])]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(normalizedQuery));
      const matchesStatus = statusFilter === "all" || service.status === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [services, query, statusFilter]);

  const openCreateModal = () => {
    setEditingService(null);
    setModalOpen(true);
  };

  const openEditModal = (service) => {
    setEditingService(service);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingService(null);
  };

  const handleSaved = async () => {
    setModalOpen(false);
    setEditingService(null);
    await loadServices();
  };

  const deleteService = async (service) => {
    const confirmed = window.confirm(`Delete "${service.name}"? This cannot be undone.`);
    if (!confirmed) return;

    setDeletingId(service.id);
    setError("");

    try {
      await apiJson(`/api/v1/admin/services/${service.id}`, { method: "DELETE" });
      await loadServices();
    } catch (deleteError) {
      setError(deleteError?.message || "Unable to delete service.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <AdminShell
      title="Services"
      active="/admin/services"
      action={
        <button type="button" onClick={openCreateModal} className="tn-btn tn-btn-primary py-2 text-[13px]">
          + Create Service
        </button>
      }
    >
      <div className="mb-5 flex flex-wrap gap-3">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search services, vendors, categories..."
          className="min-w-[240px] flex-1 rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
        />
        <div className="flex flex-wrap gap-2">
          {[
            ["all", "All"],
            ["active", "Active"],
            ["inactive", "Inactive"],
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
          {loading ? "Loading services..." : `${filteredServices.length} services shown`}
        </div>
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-[#F8F9F6] text-left text-[11.5px] font-bold uppercase tracking-[0.04em] text-tn-faint">
              {["Service", "Category / Subcategory", "Vendor", "Status", "Actions"].map((heading) => (
                <th key={heading} className="border-b border-tn-border px-4 py-3.5">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="px-4 py-8 text-[13px] text-tn-muted" colSpan={5}>
                  Loading service records...
                </td>
              </tr>
            ) : filteredServices.length === 0 ? (
              <tr>
                <td className="px-4 py-8 text-[13px] text-tn-muted" colSpan={5}>
                  No services match your filters.
                </td>
              </tr>
            ) : (
              filteredServices.map((service) => (
                <tr key={service.id} className="border-b border-tn-border last:border-b-0">
                  <td className="px-4 py-3.5 text-[13.5px] font-semibold">
                    <Link href={`/admin/services/${service.id}`} className="hover:text-tn-blue-deep">
                      {service.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3.5 text-[13.5px]">
                    <div className="font-semibold text-tn-ink">{service.categoryLabel}</div>
                    {service.subcategoryLabels?.length ? (
                      <div className="mt-1 text-[12px] text-tn-muted">{service.subcategoryLabels.join(", ")}</div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3.5 text-[13.5px]">
                    <Link href={`/admin/vendors/${service.vendorId}`} className="font-semibold text-tn-blue-deep hover:underline">
                      {service.vendorName || `Vendor #${service.vendorId}`}
                      <div className="text-xs text-tn-muted">{service.city || "City unassigned"}</div>
                    </Link>
                  </td>
                  <td className="px-4 py-3.5 text-[13.5px]">
                    <StatusPill status={service.status} />
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap gap-2">
                      <Link href={`/admin/services/${service.id}`} className="tn-btn tn-btn-ghost py-2 text-[13px]">
                        View
                      </Link>
                      <button type="button" onClick={() => openEditModal(service)} className="tn-btn tn-btn-ghost py-2 text-[13px]">
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteService(service)}
                        disabled={deletingId === service.id}
                        className="rounded-full border border-red-200 bg-white px-3 py-2 text-[13px] font-semibold text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-70"
                      >
                        {deletingId === service.id ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ServiceModal open={modalOpen} editingService={editingService} onClose={closeModal} onSaved={handleSaved} />
    </AdminShell>
  );
}
