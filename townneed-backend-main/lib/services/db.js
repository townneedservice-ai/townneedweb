const crypto = require("node:crypto");
const prisma = require("../db/prisma");

function newServiceId() {
  return `SRV-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

function toIntOrNull(value) {
  if (value === undefined || value === null || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

async function createService(payload) {
  const id = newServiceId();

  return prisma.service.create({
    data: {
      id,
      categoryId: toIntOrNull(payload.categoryId),
      categoryLabel: payload.categoryLabel,
      subcategoryId: toIntOrNull(payload.subcategoryId),
      subcategoryLabel: payload.subcategoryLabel ?? null,
      vendorId: Number(payload.vendorId),
      vendorName: payload.vendorName ?? null,
      name: payload.name,
      description: payload.description ?? "",
      image: payload.image ?? "",
      status: payload.status || "active",
    },
  });
}

async function getServiceById(id) {
  return prisma.service.findUnique({ where: { id } });
}

async function listServices({ categoryId, subcategoryId, vendorId, status, search } = {}) {
  const services = await prisma.service.findMany({ orderBy: { updatedAt: "desc" } });
  const normalizedQuery = String(search || "").trim().toLowerCase();

  return services.filter((service) => {
    const matchesCategory = categoryId === undefined || categoryId === null || categoryId === "" || String(service.categoryId) === String(categoryId);
    const matchesSubcategory =
      subcategoryId === undefined || subcategoryId === null || subcategoryId === "" || String(service.subcategoryId) === String(subcategoryId);
    const matchesVendor = vendorId === undefined || vendorId === null || vendorId === "" || String(service.vendorId) === String(vendorId);
    const matchesStatus = !status || status === "all" || service.status === status;
    const matchesQuery =
      !normalizedQuery ||
      [service.name, service.vendorName, service.categoryLabel, service.subcategoryLabel]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(normalizedQuery));

    return matchesCategory && matchesSubcategory && matchesVendor && matchesStatus && matchesQuery;
  });
}

async function updateService(id, patch) {
  const current = await prisma.service.findUnique({ where: { id } });
  if (!current) return null;

  const next = {
    categoryId: patch.categoryId !== undefined ? toIntOrNull(patch.categoryId) : current.categoryId,
    categoryLabel: patch.categoryLabel !== undefined ? patch.categoryLabel : current.categoryLabel,
    subcategoryId: patch.subcategoryId !== undefined ? toIntOrNull(patch.subcategoryId) : current.subcategoryId,
    subcategoryLabel: patch.subcategoryLabel !== undefined ? patch.subcategoryLabel : current.subcategoryLabel,
    vendorId: patch.vendorId !== undefined ? Number(patch.vendorId) : current.vendorId,
    vendorName: patch.vendorName !== undefined ? patch.vendorName : current.vendorName,
    name: patch.name !== undefined ? patch.name : current.name,
    description: patch.description !== undefined ? patch.description : current.description,
    image: patch.image !== undefined ? patch.image : current.image,
    status: patch.status !== undefined ? patch.status : current.status,
  };

  return prisma.service.update({ where: { id }, data: next });
}

async function deleteService(id) {
  await prisma.service.deleteMany({ where: { id } });
}

async function findDuplicate({ vendorId, categoryId, subcategoryId, name, excludeId }) {
  return prisma.service.findFirst({
    where: {
      vendorId: Number(vendorId),
      categoryId: toIntOrNull(categoryId),
      subcategoryId: toIntOrNull(subcategoryId),
      name: { equals: name, mode: "insensitive" },
      id: { not: excludeId || "" },
    },
  });
}

module.exports = {
  createService,
  getServiceById,
  listServices,
  updateService,
  deleteService,
  findDuplicate,
};
