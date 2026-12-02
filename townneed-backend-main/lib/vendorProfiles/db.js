const prisma = require("../db/prisma");

function toProfile(row) {
  if (!row) return null;
  return {
    vendorId: row.vendorId,
    mobileNumber: row.mobileNumber,
    whatsappNumber: row.whatsappNumber,
    email: row.email,
    address: row.address,
    serviceArea: row.serviceArea,
    availabilityStatus: row.availabilityStatus,
    updatedAt: row.updatedAt,
  };
}

async function getProfile(vendorId) {
  const row = await prisma.vendorProfile.findUnique({ where: { vendorId: Number(vendorId) } });
  return toProfile(row);
}

async function getProfiles(vendorIds) {
  if (!vendorIds || vendorIds.length === 0) return {};
  const rows = await prisma.vendorProfile.findMany({ where: { vendorId: { in: vendorIds.map(Number) } } });
  const map = {};
  rows.forEach((row) => {
    map[row.vendorId] = toProfile(row);
  });
  return map;
}

async function upsertProfile(vendorId, patch) {
  const current = await getProfile(vendorId);

  const next = {
    mobileNumber: patch.mobileNumber !== undefined ? patch.mobileNumber : current?.mobileNumber || "",
    whatsappNumber: patch.whatsappNumber !== undefined ? patch.whatsappNumber : current?.whatsappNumber || "",
    email: patch.email !== undefined ? patch.email : current?.email || "",
    address: patch.address !== undefined ? patch.address : current?.address || "",
    serviceArea: patch.serviceArea !== undefined ? patch.serviceArea : current?.serviceArea || "",
    availabilityStatus: patch.availabilityStatus !== undefined ? patch.availabilityStatus : current?.availabilityStatus || "available",
  };

  const row = await prisma.vendorProfile.upsert({
    where: { vendorId: Number(vendorId) },
    update: next,
    create: { vendorId: Number(vendorId), ...next },
  });

  return toProfile(row);
}

async function isMobileNumberTaken(mobileNumber, excludeVendorId) {
  const value = String(mobileNumber || "").trim();
  if (!value) return false;

  const row = await prisma.vendorProfile.findFirst({
    where: { mobileNumber: value, vendorId: { not: Number(excludeVendorId) || 0 } },
  });

  return Boolean(row);
}

module.exports = {
  getProfile,
  getProfiles,
  upsertProfile,
  isMobileNumberTaken,
};
