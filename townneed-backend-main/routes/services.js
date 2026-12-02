const express = require("express");

const { requireAuth } = require("../lib/support/auth");
const servicesDb = require("../lib/services/db");
const asyncHandler = require("../lib/asyncHandler");

const VALID_STATUSES = ["active", "inactive"];

const router = express.Router();

function requireAdmin(req, res) {
  const auth = requireAuth(req);
  if (!auth || auth.role !== "admin") {
    res.status(401).json({ error: "Unauthorized." });
    return null;
  }
  return auth;
}

router.get("/", asyncHandler(async (req, res) => {
  if (!requireAdmin(req, res)) return;

  const { categoryId, subcategoryId, vendorId, status, search } = req.query;
  const services = await servicesDb.listServices({ categoryId, subcategoryId, vendorId, status, search });
  res.json({ data: services });
}));

router.get("/:id", asyncHandler(async (req, res) => {
  if (!requireAdmin(req, res)) return;

  const service = await servicesDb.getServiceById(req.params.id);
  if (!service) return res.status(404).json({ error: "Service not found." });

  res.json({ data: service });
}));

router.post("/", asyncHandler(async (req, res) => {
  if (!requireAdmin(req, res)) return;

  const body = req.body || {};
  const name = String(body.serviceName || body.name || "").trim();
  const categoryId = body.categoryId ?? null;
  const categoryLabel = String(body.categoryLabel || "").trim();
  const subcategoryId = body.subcategoryId ?? null;
  const subcategoryLabel = String(body.subcategoryLabel || "").trim();
  const vendorId = body.vendorId;
  const vendorName = String(body.vendorName || "").trim();
  const status = VALID_STATUSES.includes(body.status) ? body.status : "active";

  if (!name) return res.status(400).json({ error: "Service name is required." });
  if (!categoryId || !categoryLabel) return res.status(400).json({ error: "Category is required." });
  if (!vendorId) return res.status(400).json({ error: "Vendor selection is required." });

  const duplicate = await servicesDb.findDuplicate({ vendorId, categoryId, subcategoryId, name });
  if (duplicate) {
    return res.status(409).json({ error: "This vendor already has a service with the same name in this category/subcategory." });
  }

  const service = await servicesDb.createService({
    name,
    categoryId,
    categoryLabel,
    subcategoryId,
    subcategoryLabel,
    vendorId,
    vendorName,
    description: body.description || "",
    image: body.image || "",
    status,
  });

  res.status(201).json({ data: service });
}));

router.put("/:id", asyncHandler(async (req, res) => {
  if (!requireAdmin(req, res)) return;

  const existing = await servicesDb.getServiceById(req.params.id);
  if (!existing) return res.status(404).json({ error: "Service not found." });

  const body = req.body || {};
  const patch = {};

  if (body.serviceName !== undefined || body.name !== undefined) {
    const name = String(body.serviceName ?? body.name ?? "").trim();
    if (!name) return res.status(400).json({ error: "Service name is required." });
    patch.name = name;
  }
  if (body.categoryId !== undefined) patch.categoryId = body.categoryId;
  if (body.categoryLabel !== undefined) patch.categoryLabel = String(body.categoryLabel || "").trim();
  if (body.subcategoryId !== undefined) patch.subcategoryId = body.subcategoryId;
  if (body.subcategoryLabel !== undefined) patch.subcategoryLabel = String(body.subcategoryLabel || "").trim();
  if (body.vendorId !== undefined) patch.vendorId = body.vendorId;
  if (body.vendorName !== undefined) patch.vendorName = String(body.vendorName || "").trim();
  if (body.description !== undefined) patch.description = body.description;
  if (body.image !== undefined) patch.image = body.image;
  if (body.status !== undefined) {
    if (!VALID_STATUSES.includes(body.status)) return res.status(400).json({ error: "Invalid status." });
    patch.status = body.status;
  }

  const nextVendorId = patch.vendorId !== undefined ? patch.vendorId : existing.vendorId;
  const nextCategoryId = patch.categoryId !== undefined ? patch.categoryId : existing.categoryId;
  const nextSubcategoryId = patch.subcategoryId !== undefined ? patch.subcategoryId : existing.subcategoryId;
  const nextName = patch.name !== undefined ? patch.name : existing.name;

  const duplicate = await servicesDb.findDuplicate({
    vendorId: nextVendorId,
    categoryId: nextCategoryId,
    subcategoryId: nextSubcategoryId,
    name: nextName,
    excludeId: existing.id,
  });
  if (duplicate) {
    return res.status(409).json({ error: "This vendor already has a service with the same name in this category/subcategory." });
  }

  const updated = await servicesDb.updateService(req.params.id, patch);
  res.json({ data: updated });
}));

router.delete("/:id", asyncHandler(async (req, res) => {
  if (!requireAdmin(req, res)) return;

  await servicesDb.deleteService(req.params.id);
  res.json({ data: { id: req.params.id } });
}));

module.exports = router;
