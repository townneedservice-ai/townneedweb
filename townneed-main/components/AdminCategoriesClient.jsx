"use client";

import { useEffect, useMemo, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { ImageUploadBox, validateImageFile } from "@/components/admin/VendorModal";
import { apiJson, apiUpload } from "@/lib/api";

const EMPTY_FORM = {
  label: "",
  meta: "",
  icon: "",
  parentId: "",
  image: "",
  imageFile: null,
  imagePreview: "",
  imageError: "",
  imageUploading: false,
  imageUploadPercent: 0,
};

function formatCount(value) {
  return String(Number.isFinite(Number(value)) ? value : 0);
}

function CategoryBadge({ label }) {
  return (
    <span className="inline-flex rounded-full border border-tn-border bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-tn-muted">
      {label}
    </span>
  );
}

function CategoryModal({ open, editingCategory, form, setForm, saving, error, categories, onClose, onSubmit }) {
  if (!open) {
    return null;
  }

  const isSubcategory = Boolean(form.parentId);
  const title = editingCategory
    ? isSubcategory
      ? "Edit subcategory"
      : "Edit category"
    : isSubcategory
      ? "Create a new subcategory"
      : "Create a new category";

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

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-tn-blue-deep/35 p-4 backdrop-blur-[2px]">
      <div className="max-h-[92vh] w-full max-w-[680px] overflow-y-auto rounded-[24px] border border-tn-border bg-white p-6 shadow-[0_28px_80px_rgba(13,42,74,0.2)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[12px] font-semibold uppercase tracking-[0.08em] text-tn-green-deep">Category management</div>
            <h3 className="mt-1 text-[22px] font-bold text-tn-blue-deep">{title}</h3>
          </div>
          <button type="button" onClick={onClose} className="rounded-full border border-tn-border px-3 py-1 text-[18px] leading-none text-tn-muted hover:bg-tn-surface">
            x
          </button>
        </div>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Type</label>
              <select
                value={form.parentId ? "subcategory" : "category"}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    parentId: event.target.value === "subcategory" ? current.parentId || categories[0]?.id?.toString() || "" : "",
                  }))
                }
                className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
              >
                <option value="category">Category</option>
                <option value="subcategory">Subcategory</option>
              </select>
            </div>
            <div>
              <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Parent category</label>
              <select
                value={form.parentId}
                onChange={(event) => setForm((current) => ({ ...current, parentId: event.target.value }))}
                className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue disabled:bg-tn-surface"
                disabled={form.parentId === "" && categories.length === 0}
              >
                <option value="">Top-level category</option>
                {categories.map((category) => (
                  <option key={category.id} value={String(category.id)}>
                    {category.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex gap-4">
            <ImageUploadBox
              label="Category image"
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
                <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Label</label>
                <input
                  value={form.label}
                  onChange={(event) => setForm((current) => ({ ...current, label: event.target.value }))}
                  className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                  placeholder="Deep cleaning"
                />
              </div>
              <div>
                <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Icon key</label>
                <input
                  value={form.icon}
                  onChange={(event) => setForm((current) => ({ ...current, icon: event.target.value }))}
                  className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
                  placeholder="cleaning"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Description</label>
            <textarea
              value={form.meta}
              onChange={(event) => setForm((current) => ({ ...current, meta: event.target.value }))}
              rows={4}
              className="w-full rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
              placeholder="Short description used across the site"
            />
          </div>

          {error ? <div className="rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">{error}</div> : null}

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} disabled={saving} className="tn-btn tn-btn-ghost flex-1 disabled:cursor-not-allowed disabled:opacity-70">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="tn-btn tn-btn-primary flex-1 disabled:cursor-not-allowed disabled:opacity-70">
              {saving ? "Saving..." : editingCategory ? "Save changes" : "Create item"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AdminCategoriesClient() {
  const [categories, setCategories] = useState([]);
  const [summary, setSummary] = useState({ categories: 0, subcategories: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  const loadCategories = async () => {
    setLoading(true);

    try {
      const result = await apiJson("/api/v1/admin/categories");
      const data = result.data || {};
      setCategories(Array.isArray(data.categories) ? data.categories : []);
      setSummary(data.summary || { categories: 0, subcategories: 0 });
      setError("");
    } catch (loadError) {
      setError(loadError?.message || "Unable to load categories.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCategories();
  }, []);

  const topLevelCategories = useMemo(() => categories, [categories]);

  const openCreateCategory = () => {
    setEditingCategory(null);
    setForm(EMPTY_FORM);
    setActionError("");
    setModalOpen(true);
  };

  const openCreateSubcategory = (parent) => {
    setEditingCategory(null);
    setForm({
      ...EMPTY_FORM,
      parentId: String(parent.id),
    });
    setActionError("");
    setModalOpen(true);
  };

  const openEditModal = (item, parentId = "") => {
    setEditingCategory(item);
    setForm({
      label: item.label || "",
      meta: item.meta || "",
      icon: item.icon || "",
      parentId: parentId ? String(parentId) : "",
      image: item.image || "",
      imageFile: null,
      imagePreview: item.image || "",
      imageError: "",
      imageUploading: false,
      imageUploadPercent: 0,
    });
    setActionError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) {
      return;
    }

    if (form.imagePreview && form.imagePreview.startsWith("blob:")) {
      URL.revokeObjectURL(form.imagePreview);
    }

    setModalOpen(false);
    setEditingCategory(null);
    setForm(EMPTY_FORM);
    setActionError("");
  };

  const saveCategory = async (event) => {
    event.preventDefault();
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
            throw new Error(uploadError?.message || "Unable to upload category image.");
          }
        } finally {
          setForm((current) => ({ ...current, imageUploading: false }));
        }
      }

      const payload = {
        label: form.label.trim(),
        meta: form.meta.trim(),
        icon: form.icon.trim(),
        image: imageUrl || null,
        parentId: form.parentId ? Number(form.parentId) : null,
      };

      const endpoint = editingCategory ? `/api/v1/admin/categories/${editingCategory.id}` : "/api/v1/admin/categories";
      const method = editingCategory ? "PATCH" : "POST";

      await apiJson(endpoint, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      setModalOpen(false);
      setEditingCategory(null);
      setForm(EMPTY_FORM);
      await loadCategories();
      window.dispatchEvent(new Event("townneed:catalog-updated"));
    } catch (saveError) {
      setActionError(saveError?.message || "Unable to save category.");
    } finally {
      setSaving(false);
    }
  };

  const deleteCategory = async (item) => {
    const confirmed = window.confirm(`Delete ${item.label}? This will also remove its subcategories.`);
    if (!confirmed) {
      return;
    }

    setDeletingId(item.id);
    setError("");

    try {
      await apiJson(`/api/v1/admin/categories/${item.id}`, {
        method: "DELETE",
      });
      await loadCategories();
      window.dispatchEvent(new Event("townneed:catalog-updated"));
    } catch (deleteError) {
      setError(deleteError?.message || "Unable to delete category.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <AdminShell
      title="Categories"
      active="/admin/categories"
      action={
        <button type="button" onClick={openCreateCategory} className="tn-btn tn-btn-primary py-2 text-[13px]">
          + Add category
        </button>
      }
    >
      <div className="mb-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <div className="rounded-[14px] border border-tn-border bg-tn-surface px-4 py-3.5">
          <b className="block font-mono text-[22px] text-tn-blue-deep">{formatCount(summary.categories)}</b>
          <span className="text-[12px] font-semibold text-tn-muted">Top-level categories</span>
        </div>
        <div className="rounded-[14px] border border-tn-border bg-tn-surface px-4 py-3.5">
          <b className="block font-mono text-[22px] text-tn-green-deep">{formatCount(summary.subcategories)}</b>
          <span className="text-[12px] font-semibold text-tn-muted">Subcategories</span>
        </div>
        <div className="rounded-[14px] border border-tn-border bg-tn-surface px-4 py-3.5">
          <b className="block font-mono text-[22px] text-tn-blue-deep">{formatCount(summary.categories + summary.subcategories)}</b>
          <span className="text-[12px] font-semibold text-tn-muted">Catalog items</span>
        </div>
      </div>

      {error ? <div className="mb-5 rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">{error}</div> : null}

      <div className="grid gap-5 xl:grid-cols-[1.25fr_0.75fr]">
        <section className="overflow-hidden rounded-[14px] border border-tn-border bg-tn-surface">
          <div className="border-b border-tn-border bg-[#F8F9F6] px-4 py-3 text-[12px] font-bold uppercase tracking-[0.04em] text-tn-faint">
            {loading ? "Loading categories..." : `${topLevelCategories.length} categories shown`}
          </div>
          <div className="divide-y divide-tn-border">
            {loading ? (
              <div className="px-4 py-8 text-[13px] text-tn-muted">Loading category records...</div>
            ) : topLevelCategories.length === 0 ? (
              <div className="px-4 py-8 text-[13px] text-tn-muted">No categories found.</div>
            ) : (
              topLevelCategories.map((category) => (
                <div key={category.id} className="px-4 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[15px] font-bold text-tn-ink">{category.label}</h3>
                        <CategoryBadge label={category.icon} />
                        <CategoryBadge label={`${category.subcategories?.length || 0} subcategories`} />
                      </div>
                      <p className="mt-1 max-w-[64ch] text-[13px] text-tn-muted">{category.meta}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => openCreateSubcategory(category)} className="tn-btn tn-btn-ghost py-2 text-[13px]">
                        + Subcategory
                      </button>
                      <button type="button" onClick={() => openEditModal(category)} className="tn-btn tn-btn-ghost py-2 text-[13px]">
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCategory(category)}
                        disabled={deletingId === category.id}
                        className="rounded-full border border-red-200 bg-white px-3 py-2 text-[13px] font-semibold text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-70"
                      >
                        {deletingId === category.id ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2">
                    {category.subcategories?.length > 0 ? (
                      category.subcategories.map((subcategory) => (
                        <div key={subcategory.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-tn-border bg-white px-4 py-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-[14px] font-semibold text-tn-ink">{subcategory.label}</h4>
                              <CategoryBadge label={subcategory.icon} />
                            </div>
                            <p className="mt-1 text-[12.5px] text-tn-muted">{subcategory.meta}</p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => openEditModal(subcategory, category.id)} className="tn-btn tn-btn-ghost py-2 text-[13px]">
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteCategory(subcategory)}
                              disabled={deletingId === subcategory.id}
                              className="rounded-full border border-red-200 bg-white px-3 py-2 text-[13px] font-semibold text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-70"
                            >
                              {deletingId === subcategory.id ? "Deleting..." : "Delete"}
                            </button>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="rounded-[12px] border border-dashed border-tn-border bg-white px-4 py-4 text-[13px] text-tn-muted">
                        No subcategories yet. Add one from this category card.
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <aside className="space-y-4">
          <div className="rounded-[14px] border border-tn-border bg-tn-surface p-4">
            <h3 className="text-[15px] font-bold text-tn-ink">Sync rules</h3>
            <p className="mt-2 text-[13px] text-tn-muted">
              Categories and subcategories live in the database. The vendor form and the public homepage both read from the same catalog, so updates here show up everywhere.
            </p>
          </div>
          <div className="rounded-[14px] border border-tn-border bg-tn-surface p-4">
            <h3 className="text-[15px] font-bold text-tn-ink">Quick actions</h3>
            <div className="mt-3 space-y-2">
              <button type="button" onClick={openCreateCategory} className="tn-btn tn-btn-primary w-full">
                Add top-level category
              </button>
              <button
                type="button"
                onClick={() => openCreateSubcategory(topLevelCategories[0] || { id: "" })}
                disabled={topLevelCategories.length === 0}
                className="tn-btn tn-btn-ghost w-full disabled:cursor-not-allowed disabled:opacity-70"
              >
                Add subcategory
              </button>
            </div>
          </div>
        </aside>
      </div>

      <CategoryModal
        open={modalOpen}
        editingCategory={editingCategory}
        form={form}
        setForm={setForm}
        saving={saving}
        error={actionError}
        categories={topLevelCategories}
        onClose={closeModal}
        onSubmit={saveCategory}
      />
    </AdminShell>
  );
}
