const DEFAULT_CONFIG = Object.freeze({
  platformFee: { enabled: false, type: "fixed", valueMinor: 0, percentBps: 0 },
  tax: { enabled: false, name: "Tax", percentBps: 0, base: "ride_plus_platform" },
});

const TAX_BASES = new Set(["platform_only", "ride_only", "ride_plus_platform"]);

function mergeConfig(config) {
  return {
    platformFee: { ...DEFAULT_CONFIG.platformFee, ...(config?.platformFee || {}) },
    tax: { ...DEFAULT_CONFIG.tax, ...(config?.tax || {}) },
  };
}

function validateConfig(input) {
  const config = mergeConfig(input);
  if (typeof config.platformFee.enabled !== "boolean") throw new Error("Platform fee enabled must be true or false.");
  if (!["fixed", "percentage"].includes(config.platformFee.type)) throw new Error("Select a valid platform fee type.");
  if (!Number.isSafeInteger(config.platformFee.valueMinor) || config.platformFee.valueMinor < 0) throw new Error("Platform fee amount must be a non-negative integer in paise.");
  if (!Number.isSafeInteger(config.platformFee.percentBps) || config.platformFee.percentBps < 0 || config.platformFee.percentBps > 10000) throw new Error("Platform fee percentage must be between 0 and 100%.");
  if (typeof config.tax.enabled !== "boolean") throw new Error("Tax enabled must be true or false.");
  if (typeof config.tax.name !== "string" || !config.tax.name.trim() || config.tax.name.length > 80) throw new Error("Tax name is required and must be at most 80 characters.");
  if (!Number.isSafeInteger(config.tax.percentBps) || config.tax.percentBps < 0 || config.tax.percentBps > 10000) throw new Error("Tax percentage must be between 0 and 100%.");
  if (!TAX_BASES.has(config.tax.base)) throw new Error("Select a valid tax calculation base.");
  return config;
}

async function resolveFeeTaxConfig(db, cityKey, vehicleTypeId) {
  const scopes = [`city:${cityKey}:vehicle:${vehicleTypeId}`, `city:${cityKey}`, `vehicle:${vehicleTypeId}`, "global"];
  const rows = await db.transportFeeTaxConfig.findMany({ where: { scope: { in: scopes } } });
  const byScope = new Map(rows.map((row) => [row.scope, row.config]));
  for (const scope of scopes) if (byScope.has(scope)) return validateConfig(byScope.get(scope));
  return validateConfig(DEFAULT_CONFIG);
}

function roundMinor(amount, bps) {
  return Number((BigInt(amount) * BigInt(bps) + 5000n) / 10000n);
}

function applyFeeTax(rideFare, config) {
  const resolved = validateConfig(config);
  const platformFeeMinor = resolved.platformFee.enabled
    ? resolved.platformFee.type === "percentage" ? roundMinor(rideFare, resolved.platformFee.percentBps) : resolved.platformFee.valueMinor
    : 0;
  const taxBaseMinor = resolved.tax.base === "platform_only" ? platformFeeMinor
    : resolved.tax.base === "ride_only" ? rideFare : rideFare + platformFeeMinor;
  const taxMinor = resolved.tax.enabled ? roundMinor(taxBaseMinor, resolved.tax.percentBps) : 0;
  return {
    rideFareSubtotalMinor: rideFare,
    platformFeeMinor,
    platformFeeType: resolved.platformFee.type,
    platformFeePercentBps: resolved.platformFee.percentBps,
    taxMinor,
    taxName: resolved.tax.name,
    taxPercentBps: resolved.tax.percentBps,
    taxBase: resolved.tax.base,
    totalMinor: rideFare + platformFeeMinor + taxMinor,
  };
}

module.exports = { DEFAULT_CONFIG, TAX_BASES, validateConfig, resolveFeeTaxConfig, applyFeeTax };
