const express = require("express");

const { requireAuth } = require("../lib/support/auth");
const { vendorMatchesCategory, vendorMatchesSubcategory, sortVendorsForAssignment } = require("../lib/shared/categoryMatch");
const vendorProfiles = require("../lib/vendorProfiles/db");
const asyncHandler = require("../lib/asyncHandler");
const prisma = require("../lib/db/prisma");

const router = express.Router();

function toVendor(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    subcategories: row.subcategories,
    zone: row.zone,
    rating: row.rating,
    jobs: row.jobs,
    status: row.status,
    distanceKm: row.distanceKm,
    price: row.price,
    mrp: row.mrp,
    badge: row.badge,
    image: row.image,
  };
}

function mergeProfile(vendor, profilesById) {
  return { ...vendor, profile: profilesById[vendor.id] || null };
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const vendors = (await prisma.vendor.findMany({ orderBy: { createdAt: "desc" } })).map(toVendor);
    const { category, subcategory, search } = req.query;

    let filtered = vendors
      .filter((vendor) => vendorMatchesCategory(vendor, category))
      .filter((vendor) => vendorMatchesSubcategory(vendor, subcategory));

    const normalizedSearch = String(search || "").trim().toLowerCase();
    if (normalizedSearch) {
      filtered = filtered.filter((vendor) => String(vendor.name || "").toLowerCase().includes(normalizedSearch));
    }

    filtered = sortVendorsForAssignment(filtered);

    const profilesById = await vendorProfiles.getProfiles(filtered.map((vendor) => vendor.id));
    const merged = filtered.map((vendor) => mergeProfile(vendor, profilesById));

    res.json({ data: merged });
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const vendor = await prisma.vendor.findUnique({ where: { id: Number(req.params.id) } });

    if (!vendor) {
      return res.status(404).json({ error: "Vendor not found." });
    }

    const profile = await vendorProfiles.getProfile(req.params.id);
    res.json({ data: { ...toVendor(vendor), profile } });
  })
);

router.put(
  "/:id/profile",
  asyncHandler(async (req, res) => {
    const auth = requireAuth(req);
    if (!auth || auth.role !== "admin") {
      return res.status(401).json({ error: "Unauthorized." });
    }

    const vendorId = req.params.id;
    const body = req.body || {};

    const mobileNumber = typeof body.mobileNumber === "string" ? body.mobileNumber.trim() : "";
    if (mobileNumber) {
      const digitsOnly = mobileNumber.replace(/[^\d]/g, "");
      if (digitsOnly.length < 10) {
        return res.status(400).json({ error: "Enter a valid mobile number." });
      }
      if (await vendorProfiles.isMobileNumberTaken(mobileNumber, vendorId)) {
        return res.status(409).json({ error: "This mobile number is already assigned to another vendor." });
      }
    }

    const patch = {};
    if (body.mobileNumber !== undefined) patch.mobileNumber = mobileNumber;
    if (body.whatsappNumber !== undefined) patch.whatsappNumber = String(body.whatsappNumber || "").trim();
    if (body.email !== undefined) patch.email = String(body.email || "").trim();
    if (body.address !== undefined) patch.address = String(body.address || "").trim();
    if (body.serviceArea !== undefined) patch.serviceArea = String(body.serviceArea || "").trim();
    if (body.availabilityStatus !== undefined) {
      if (!["available", "unavailable"].includes(body.availabilityStatus)) {
        return res.status(400).json({ error: "Invalid availability status." });
      }
      patch.availabilityStatus = body.availabilityStatus;
    }

    const updated = await vendorProfiles.upsertProfile(vendorId, patch);
    res.json({ data: updated });
  })
);

module.exports = router;
