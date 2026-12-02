const express = require("express");

const { requireUnverifiedAdmin } = require("../lib/support/auth");
const asyncHandler = require("../lib/asyncHandler");
const prisma = require("../lib/db/prisma");

const VALID_STATUSES = ["online", "busy", "offline"];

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

router.get(
  "/",
  asyncHandler(async (req, res) => {
    if (!requireUnverifiedAdmin(req)) return res.status(401).json({ error: "Unauthorized." });

    const vendors = await prisma.vendor.findMany({ orderBy: { createdAt: "desc" } });

    const total = vendors.length;
    const online = vendors.filter((vendor) => vendor.status === "online").length;
    const busy = vendors.filter((vendor) => vendor.status === "busy").length;
    const averageRating = total > 0 ? vendors.reduce((sum, vendor) => sum + Number(vendor.rating || 0), 0) / total : 0;

    res.json({
      data: vendors.map(toVendor),
      summary: { online, busy, total, averageRating: averageRating.toFixed(1) },
    });
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    if (!requireUnverifiedAdmin(req)) return res.status(401).json({ error: "Unauthorized." });

    const body = req.body || {};
    const name = String(body.name || "").trim();
    if (!name) return res.status(400).json({ error: "Vendor name is required." });

    if (body.status !== undefined && !VALID_STATUSES.includes(body.status)) {
      return res.status(400).json({ error: "Invalid status." });
    }

    const vendor = await prisma.vendor.create({
      data: {
        name,
        category: String(body.category || "").trim(),
        subcategories: Array.isArray(body.subcategories) ? body.subcategories : [],
        zone: body.zone ? String(body.zone).trim() : null,
        rating: Number.isFinite(Number(body.rating)) ? Number(body.rating) : 0,
        jobs: Number.isFinite(Number(body.jobs)) ? Number(body.jobs) : 0,
        status: body.status || "online",
        distanceKm: Number.isFinite(Number(body.distanceKm)) ? Number(body.distanceKm) : 0,
        price: Number.isFinite(Number(body.price)) ? Number(body.price) : 0,
        mrp: body.mrp !== undefined && body.mrp !== null && body.mrp !== "" ? Number(body.mrp) : null,
        badge: body.badge ? String(body.badge).trim() : null,
        image: body.image || null,
      },
    });

    res.status(201).json({ data: toVendor(vendor) });
  })
);

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    if (!requireUnverifiedAdmin(req)) return res.status(401).json({ error: "Unauthorized." });

    const id = Number(req.params.id);
    const existing = await prisma.vendor.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: "Vendor not found." });

    const body = req.body || {};
    const data = {};

    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (!name) return res.status(400).json({ error: "Vendor name is required." });
      data.name = name;
    }
    if (body.category !== undefined) data.category = String(body.category).trim();
    if (body.subcategories !== undefined) data.subcategories = Array.isArray(body.subcategories) ? body.subcategories : [];
    if (body.zone !== undefined) data.zone = body.zone ? String(body.zone).trim() : null;
    if (body.rating !== undefined) data.rating = Number(body.rating);
    if (body.jobs !== undefined) data.jobs = Number(body.jobs);
    if (body.status !== undefined) {
      if (!VALID_STATUSES.includes(body.status)) return res.status(400).json({ error: "Invalid status." });
      data.status = body.status;
    }
    if (body.distanceKm !== undefined) data.distanceKm = Number(body.distanceKm);
    if (body.price !== undefined) data.price = Number(body.price);
    if (body.mrp !== undefined) data.mrp = body.mrp !== null && body.mrp !== "" ? Number(body.mrp) : null;
    if (body.badge !== undefined) data.badge = body.badge ? String(body.badge).trim() : null;
    if (body.image !== undefined) data.image = body.image || null;

    const updated = await prisma.vendor.update({ where: { id }, data });
    res.json({ data: toVendor(updated) });
  })
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    if (!requireUnverifiedAdmin(req)) return res.status(401).json({ error: "Unauthorized." });

    const id = Number(req.params.id);
    await prisma.vendor.deleteMany({ where: { id } });
    res.json({ data: { id } });
  })
);

module.exports = router;
