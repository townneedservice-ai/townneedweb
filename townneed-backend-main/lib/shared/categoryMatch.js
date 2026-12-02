// Ported from components/AdminBookingsClient.jsx so vendor<->category matching
// behaves identically everywhere (booking assignment, services catalog, vendor proxy).

function normalizeCategoryValue(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function vendorMatchesCategory(vendor, categoryLabel) {
  if (!categoryLabel) return true;

  const target = normalizeCategoryValue(categoryLabel);
  if (!target) return true;

  if (normalizeCategoryValue(vendor.category) === target) {
    return true;
  }

  const subcategories = Array.isArray(vendor.subcategories) ? vendor.subcategories : [];
  return subcategories.some((subCategory) => normalizeCategoryValue(subCategory) === target);
}

function vendorMatchesSubcategory(vendor, subcategoryLabel) {
  if (!subcategoryLabel) return true;

  const target = normalizeCategoryValue(subcategoryLabel);
  if (!target) return true;

  const subcategories = Array.isArray(vendor.subcategories) ? vendor.subcategories : [];
  return subcategories.some((subCategory) => normalizeCategoryValue(subCategory) === target);
}

function sortVendorsForAssignment(vendors) {
  const statusRank = { online: 0, busy: 1, offline: 2 };

  return [...vendors].sort((a, b) => {
    const statusDiff = (statusRank[a.status] ?? 3) - (statusRank[b.status] ?? 3);
    if (statusDiff !== 0) return statusDiff;

    const distanceA = Number(a.distanceKm);
    const distanceB = Number(b.distanceKm);
    const distanceDiff = (Number.isFinite(distanceA) ? distanceA : Infinity) - (Number.isFinite(distanceB) ? distanceB : Infinity);
    if (distanceDiff !== 0) return distanceDiff;

    const ratingDiff = (Number(b.rating) || 0) - (Number(a.rating) || 0);
    if (ratingDiff !== 0) return ratingDiff;

    return (Number(b.jobs) || 0) - (Number(a.jobs) || 0);
  });
}

module.exports = {
  normalizeCategoryValue,
  vendorMatchesCategory,
  vendorMatchesSubcategory,
  sortVendorsForAssignment,
};
