"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { apiJson, apiUpload } from "@/lib/api";
import { useCategoryCatalog } from "./useCategoryCatalog";

const EMPTY_FORM = {
  name: "",
  category: "",
  subcategories: [],
  zone: "",
  rating: "4.7",
  jobs: "0",
  status: "online",
  distanceKm: "1.0",
  price: "399",
  mrp: "",
  badge: "",
  image: "",
  imageFile: null,
  imagePreview: "",
  imageError: "",
  imageUploading: false,
  imageUploadPercent: 0,
  mobileNumber: "",
  whatsappNumber: "",
  email: "",
  address: "",
  serviceArea: "",
  city: "",
  availabilityStatus: "available",
};

export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function validateImageFile(file) {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    return "Only JPG, PNG or WEBP images are allowed.";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return "Image must be 5MB or smaller.";
  }
  return "";
}

export const STATUS_OPTIONS = [
  { value: "online", label: "Online" },
  { value: "busy", label: "Busy" },
  { value: "offline", label: "Offline" },
];

const AVAILABILITY_OPTIONS = [
  { value: "available", label: "Available" },
  { value: "unavailable", label: "Unavailable" },
];

function isValidMobileNumber(value) {
  return /^\d{10}$/.test(String(value || ""));
}

export function SubcategoryDropdown({ value, onChange, options, disabled }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  const selectedCount = value.length;
  const selectedLabels = options.filter((option) => value.includes(option.label)).map((option) => option.label);

  const toggleOption = (label) => {
    const next = value.includes(label) ? value.filter((item) => item !== label) : [...value, label];
    onChange(next);
  };

  useEffect(() => {
    if (disabled) {
      setOpen(false);
    }
  }, [disabled]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between gap-3 rounded-[12px] border border-tn-border bg-white px-4 py-3 text-left text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue disabled:cursor-not-allowed disabled:bg-tn-surface"
      >
        <span className="min-w-0 flex-1 truncate">
          {selectedCount > 0 ? selectedLabels.join(", ") : "Choose subcategories"}
        </span>
        <span className="shrink-0 text-[12px] font-semibold text-tn-muted">{selectedCount > 0 ? `${selectedCount} selected` : "Select"}</span>
      </button>

      {open ? (
        <div className="absolute left-0 right-0 top-full z-30 mt-2 max-h-[240px] overflow-auto rounded-[14px] border border-tn-border bg-white p-2 shadow-[0_18px_50px_rgba(13,42,74,0.16)]">
          {options.length === 0 ? (
            <div className="px-3 py-2 text-[13px] text-tn-muted">No subcategories available.</div>
          ) : (
            options.map((option) => {
              const checked = value.includes(option.label);

              return (
                <label
                  key={option.id}
                  className="flex cursor-pointer items-start gap-3 rounded-[10px] px-3 py-2 text-[13px] text-tn-ink hover:bg-tn-surface"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleOption(option.label)}
                    className="mt-0.5 h-4 w-4 rounded border-tn-border text-tn-blue focus:ring-tn-blue"
                  />
                  <span className="min-w-0">
                    <span className="block font-semibold">{option.label}</span>
                    <span className="block text-[12px] text-tn-muted">{option.meta}</span>
                  </span>
                </label>
              );
            })
          )}
        </div>
      ) : null}
    </div>
  );
}

export function ImageUploadBox({ label = "Vendor image", required = true, previewUrl, error, uploading, uploadPercent, onSelect, onRemove }) {
  const inputRef = useRef(null);

  return (
    <div>
      <label className="mb-2 block text-[13px] font-semibold text-tn-ink">
        {label} {required ? <span className="text-red-600">*</span> : null}
      </label>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onSelect(file);
        }}
      />

      {previewUrl ? (
        <div className="group relative h-[120px] w-[120px] overflow-hidden rounded-[16px] border border-tn-border">
          <img src={previewUrl} alt="Preview" className="h-full w-full object-cover" />
          {uploading ? (
            <div className="absolute inset-0 flex items-center justify-center bg-tn-blue-deep/60 text-[12px] font-bold text-white">
              {uploadPercent}%
            </div>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-tn-blue-deep/0 opacity-0 transition-opacity duration-200 group-hover:bg-tn-blue-deep/55 group-hover:opacity-100">
              <button type="button" onClick={() => inputRef.current?.click()} className="rounded-full bg-white px-2.5 py-1 text-[10.5px] font-bold text-tn-blue-deep">
                Change Image
              </button>
              <button type="button" onClick={onRemove} className="rounded-full bg-white px-2.5 py-1 text-[10.5px] font-bold text-red-600">
                Remove Image
              </button>
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className={`flex h-[120px] w-[120px] flex-col items-center justify-center gap-1.5 rounded-[16px] border-2 border-dashed text-tn-muted transition-colors hover:border-tn-blue hover:text-tn-blue-deep ${
            error ? "border-red-300 bg-red-50" : "border-tn-border bg-tn-surface"
          }`}
        >
          <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6" aria-hidden="true">
            <path d="M12 16V4m0 0L7 9m5-5l5 5M5 20h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="text-[11px] font-semibold">Upload Image</span>
        </button>
      )}

      {error ? (
        <p className="mt-1.5 max-w-[120px] text-[11.5px] font-semibold text-red-600">{error}</p>
      ) : (
        <p className="mt-1.5 max-w-[120px] text-[11px] text-tn-muted">JPG, PNG or WEBP, up to 5MB</p>
      )}
    </div>
  );
}

export function VendorModal({ open, editingVendor, onClose, onSaved }) {
  const catalog = useCategoryCatalog();
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [cities, setCities] = useState([]);
  const [citiesLoading, setCitiesLoading] = useState(true);
  const [citiesError, setCitiesError] = useState("");

  useEffect(() => {
    if (!open) return;

    let active = true;
    setCitiesLoading(true);
    setCitiesError("");
    apiJson("/api/v1/cities").then(({ data }) => {
      if (active) setCities(data);
    }).catch(() => {
      if (active) setCitiesError("Could not load service cities.");
    }).finally(() => {
      if (active) setCitiesLoading(false);
    });
    return () => { active = false; };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    if (editingVendor) {
      setForm({
        name: editingVendor.name || "",
        category: editingVendor.category || "",
        subcategories: Array.isArray(editingVendor.subcategories) ? editingVendor.subcategories : [],
        zone: editingVendor.zone || "",
        rating: String(editingVendor.rating ?? ""),
        jobs: String(editingVendor.jobs ?? ""),
        status: editingVendor.status || "online",
        distanceKm: String(editingVendor.distanceKm ?? ""),
        price: String(editingVendor.price ?? ""),
        mrp: editingVendor.mrp != null ? String(editingVendor.mrp) : "",
        badge: editingVendor.badge || "",
        image: editingVendor.image || "",
        imageFile: null,
        imagePreview: editingVendor.image || "",
        imageError: "",
        imageUploading: false,
        imageUploadPercent: 0,
        mobileNumber: editingVendor.mobileNumber || "",
        whatsappNumber: editingVendor.whatsappNumber || "",
        email: editingVendor.email || "",
        address: editingVendor.address || "",
        serviceArea: editingVendor.serviceArea || "",
        city: editingVendor.city || "",
        availabilityStatus: editingVendor.availabilityStatus || "available",
      });
      setActionError("");
      return;
    }

    setForm(EMPTY_FORM);
    setActionError("");
  }, [open, editingVendor]);

  const categoryOptions = catalog.categories.filter((option) => !["transport", "transport services"].includes(String(option.label || "").trim().toLowerCase()));
  const selectedCategory = categoryOptions.find((item) => item.label === form.category) || null;
  const subcategoryOptions = useMemo(
    () => catalog.subcategories.filter((item) => item.parentId === selectedCategory?.id),
    [catalog.subcategories, selectedCategory?.id]
  );

  if (!open) {
    return null;
  }

  const handleImageSelect = (file) => {
    const validationError = validateImageFile(file);
    if (validationError) {
      setForm((current) => ({ ...current, imageError: validationError }));
      return;
    }

    setForm((current) => {
      if (current.imagePreview && current.imagePreview.startsWith("blob:")) {
        URL.revokeObjectURL(current.imagePreview);
      }
      return { ...current, imageFile: file, imagePreview: URL.createObjectURL(file), imageError: "" };
    });
  };

  const handleImageRemove = () => {
    setForm((current) => {
      if (current.imagePreview && current.imagePreview.startsWith("blob:")) {
        URL.revokeObjectURL(current.imagePreview);
      }
      return { ...current, image: "", imageFile: null, imagePreview: "", imageError: "" };
    });
  };

  const handleClose = () => {
    if (saving) return;
    if (form.imagePreview && form.imagePreview.startsWith("blob:")) {
      URL.revokeObjectURL(form.imagePreview);
    }
    onClose();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!editingVendor && !form.imageFile && !form.image) {
      setForm((current) => ({ ...current, imageError: "Please upload a vendor image." }));
      setActionError("Vendor image is required.");
      return;
    }

    if (form.category && !categoryOptions.some((option) => option.label === form.category)) {
      setActionError(`"${form.category}" is not a current category. Please pick a valid one before saving.`);
      return;
    }

    if (!form.mobileNumber.trim()) {
      setActionError("Mobile number is required.");
      return;
    }

    if (!isValidMobileNumber(form.mobileNumber)) {
      setActionError("Mobile number must contain exactly 10 digits.");
      return;
    }

    if (form.whatsappNumber.trim() && !isValidMobileNumber(form.whatsappNumber)) {
      setActionError("WhatsApp number must contain exactly 10 digits.");
      return;
    }

    setSaving(true);
    setActionError("");

    let imageUrl = form.image || "";
    let softWarning = "";

    try {
      if (form.imageFile) {
        setForm((current) => ({ ...current, imageUploading: true, imageUploadPercent: 0 }));

        try {
          const result = await apiUpload("/api/v1/admin/uploads", form.imageFile, {
            onProgress: (percent) => setForm((current) => ({ ...current, imageUploadPercent: percent })),
          });
          imageUrl = result?.url || imageUrl;
        } catch (uploadError) {
          if (uploadError?.status === 404) {
            softWarning = "Vendor saved, but the image couldn't be uploaded yet - image upload is waiting on a backend update.";
            imageUrl = form.image || "";
          } else {
            throw new Error(uploadError?.message || "Unable to upload vendor image.");
          }
        } finally {
          setForm((current) => ({ ...current, imageUploading: false }));
        }
      }

      const payload = {
        name: form.name.trim(),
        category: form.category.trim(),
        subcategories: form.subcategories,
        zone: form.zone.trim(),
        rating: Number(form.rating),
        jobs: Number(form.jobs),
        status: form.status,
        distanceKm: Number(form.distanceKm),
        price: Number(form.price),
        ...(form.mrp.trim() !== "" ? { mrp: Number(form.mrp) } : {}),
        badge: form.badge.trim(),
        ...(imageUrl ? { image: imageUrl } : {}),
        mobileNumber: form.mobileNumber.trim(),
        whatsappNumber: form.whatsappNumber.trim(),
        email: form.email.trim(),
        address: form.address.trim(),
        serviceArea: form.serviceArea.trim(),
        city: form.city.trim(),
        availabilityStatus: form.availabilityStatus,
      };

      const endpoint = editingVendor ? `/api/v1/admin/vendors/${editingVendor.id}` : "/api/v1/admin/vendors";
      const method = editingVendor ? "PATCH" : "POST";

      const vendorResult = await apiJson(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const vendorId = editingVendor?.id ?? vendorResult?.data?.id;

      onSaved({
        warning: softWarning,
        vendor: { id: vendorId, name: form.name.trim(), category: form.category.trim() },
      });
    } catch (saveError) {
      setActionError(saveError?.message || "Unable to save vendor.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-tn-blue-deep/35 p-4 backdrop-blur-[2px]">
      <div className="max-h-[92vh] w-full max-w-[720px] overflow-y-auto rounded-[24px] border border-tn-border bg-white p-6 shadow-[0_28px_80px_rgba(13,42,74,0.2)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[12px] font-semibold uppercase tracking-[0.08em] text-tn-green-deep">
              {editingVendor ? "Update vendor" : "Add vendor"}
            </div>
            <h3 className="mt-1 text-[22px] font-bold text-tn-blue-deep">{editingVendor ? "Edit vendor profile" : "Create a new vendor"}</h3>
          </div>
          <button type="button" onClick={handleClose} className="rounded-full border border-tn-border px-3 py-1 text-[18px] leading-none text-tn-muted hover:bg-tn-surface">
            x
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="flex gap-4">
            <ImageUploadBox
              previewUrl={form.imagePreview}
              error={form.imageError}
              uploading={form.imageUploading}
              uploadPercent={form.imageUploadPercent}
              onSelect={handleImageSelect}
              onRemove={handleImageRemove}
            />
            <div className="flex-1">
              <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Vendor name</label>
              <input
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                placeholder="Suresh Cool Care"
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Category</label>
              <select
                value={form.category}
                onChange={(event) => setForm((current) => ({ ...current, category: event.target.value, subcategories: [] }))}
                className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                required
              >
                <option value="" disabled>
                  Select category
                </option>
                {categoryOptions.map((option) => (
                  <option key={option.label} value={option.label}>
                    {option.label}
                  </option>
                ))}
                {form.category && !categoryOptions.some((option) => option.label === form.category) ? (
                  <option value={form.category}>{form.category}</option>
                ) : null}
              </select>
              {form.category && !categoryOptions.some((option) => option.label === form.category) ? (
                <p className="mt-1.5 text-[12px] font-semibold text-red-600">
                  "{form.category}" is not a current category. Please pick a valid one from this list before saving.
                </p>
              ) : null}
            </div>
            <div className="relative">
              <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Subcategories</label>
              <SubcategoryDropdown
                value={form.subcategories}
                onChange={(next) => setForm((current) => ({ ...current, subcategories: next }))}
                options={subcategoryOptions}
                disabled={!form.category || subcategoryOptions.length === 0}
              />
              <div className="mt-2 text-[12px] text-tn-muted">Pick one or more subcategories from the dropdown.</div>
            </div>
            <div>
              <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Zone</label>
              <input
                value={form.zone}
                onChange={(event) => setForm((current) => ({ ...current, zone: event.target.value }))}
                className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                placeholder="Gachibowli"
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

          <div className="rounded-[16px] border border-tn-border bg-tn-surface/60 p-4">
            <div className="mb-3 text-[12px] font-bold uppercase tracking-[0.06em] text-tn-faint">Contact &amp; profile</div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-[13px] font-semibold text-tn-ink">
                  Mobile number <span className="text-red-600">*</span>
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  minLength={10}
                  maxLength={10}
                  pattern="[0-9]{10}"
                  value={form.mobileNumber}
                  onChange={(event) => setForm((current) => ({ ...current, mobileNumber: event.target.value.replace(/\D/g, "").slice(0, 10) }))}
                  className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                  placeholder="98xxxxxx21"
                />
              </div>
              <div>
                <label className="mb-2 block text-[13px] font-semibold text-tn-ink">WhatsApp number</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  minLength={10}
                  maxLength={10}
                  pattern="[0-9]{10}"
                  value={form.whatsappNumber}
                  onChange={(event) => setForm((current) => ({ ...current, whatsappNumber: event.target.value.replace(/\D/g, "").slice(0, 10) }))}
                  className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                  placeholder="98xxxxxx21"
                />
              </div>
              <div>
                <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Email (optional)</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
                  className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                  placeholder="vendor@example.com"
                />
              </div>
              <div>
                <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Availability status</label>
                <select
                  value={form.availabilityStatus}
                  onChange={(event) => setForm((current) => ({ ...current, availabilityStatus: event.target.value }))}
                  className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                >
                  {AVAILABILITY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="vendor-city" className="mb-2 block text-[13px] font-semibold text-tn-ink">Service city</label>
                <select
                  id="vendor-city"
                  value={cities.find((city) => city.toLowerCase() === form.city.toLowerCase()) || ""}
                  onChange={(event) => setForm((current) => ({ ...current, city: event.target.value }))}
                  required
                  disabled={citiesLoading || Boolean(citiesError) || !cities.length}
                  className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink"
                >
                  <option value="">{citiesLoading ? "Loading cities..." : "Select a service city"}</option>
                  {cities.map((city) => <option key={city} value={city}>{city}</option>)}
                </select>
                {citiesError ? <p role="alert" className="mt-1 text-xs text-red-700">{citiesError}</p> : null}
                {!citiesLoading && !citiesError && !cities.length ? (
                  <a href="/admin/settings#service-cities" className="mt-1 inline-block text-xs font-semibold text-tn-blue-deep">
                    Add a city in Admin Settings
                  </a>
                ) : null}
              </div>
              <div>
                <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Service area</label>
                <input
                  value={form.serviceArea}
                  onChange={(event) => setForm((current) => ({ ...current, serviceArea: event.target.value }))}
                  className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                  placeholder="Gachibowli, Madhapur, HiTec City"
                />
              </div>
              <div>
                <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Address</label>
                <input
                  value={form.address}
                  onChange={(event) => setForm((current) => ({ ...current, address: event.target.value }))}
                  className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                  placeholder="Shop / house address"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-4">
            <div>
              <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Rating</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="5"
                value={form.rating}
                onChange={(event) => setForm((current) => ({ ...current, rating: event.target.value }))}
                className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                placeholder="4.7"
              />
            </div>
            <div>
              <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Jobs</label>
              <input
                type="number"
                min="0"
                value={form.jobs}
                onChange={(event) => setForm((current) => ({ ...current, jobs: event.target.value }))}
                className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                placeholder="0"
              />
            </div>
            <div>
              <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Distance km</label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={form.distanceKm}
                onChange={(event) => setForm((current) => ({ ...current, distanceKm: event.target.value }))}
                className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                placeholder="1.0"
              />
            </div>
            <div>
              <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Price</label>
              <input
                type="number"
                min="0"
                value={form.price}
                onChange={(event) => setForm((current) => ({ ...current, price: event.target.value }))}
                className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                placeholder="399"
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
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
            <div>
              <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Badge initials</label>
              <input
                value={form.badge}
                onChange={(event) => setForm((current) => ({ ...current, badge: event.target.value }))}
                className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                placeholder="SC"
              />
            </div>
          </div>

          {actionError ? <div className="rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">{actionError}</div> : null}

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={handleClose} disabled={saving} className="tn-btn tn-btn-ghost flex-1 disabled:cursor-not-allowed disabled:opacity-70">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="tn-btn tn-btn-primary flex-1 disabled:cursor-not-allowed disabled:opacity-70">
              {form.imageUploading ? `Uploading image... ${form.imageUploadPercent}%` : saving ? "Saving..." : editingVendor ? "Save changes" : "Create vendor"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
