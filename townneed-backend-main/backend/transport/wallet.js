const { TransportRequestError } = require("./transport-error");

const MAX_MINOR = 2147483647;
const defaults = Object.freeze({
  enabled: false, minimumRechargeMinor: 0, recommendedRechargeMinor: 0,
  lowBalanceMinor: 0, minimumAssignmentMinor: 0, taxSettlement: "none", taxApproval: "",
});

function fail(message, status = 400) {
  throw new TransportRequestError(message, status);
}

function minor(value, label, minimum = 0) {
  if (!Number.isInteger(value) || value < minimum || value > MAX_MINOR) fail(`Invalid ${label}.`);
  return value;
}

function field(value, label, max = 240, required = true) {
  if (typeof value !== "string" || value.trim().length > max || (required && !value.trim())) {
    fail(`Enter a valid ${label}.`);
  }
  return value.trim();
}

function settingsInput(input) {
  const output = { ...defaults };
  if (typeof input?.enabled !== "boolean") fail("Choose whether to enforce wallets.");
  output.enabled = input.enabled;
  for (const key of ["minimumRechargeMinor", "recommendedRechargeMinor", "lowBalanceMinor", "minimumAssignmentMinor"]) {
    output[key] = minor(input[key], key);
  }
  if (output.recommendedRechargeMinor < output.minimumRechargeMinor) fail("Recommended recharge must cover the minimum recharge.");
  if (!["none", "platform_only", "all"].includes(input.taxSettlement)) fail("Select a tax settlement policy.");
  output.taxSettlement = input.taxSettlement;
  output.taxApproval = input.taxSettlement === "none" ? "" : field(input.taxApproval, "tax approval reference");
  return output;
}

async function settingsFor(db, city) {
  const key = city?.trim().toLowerCase();
  const rows = await db.transportWalletSettings.findMany({ where: { scope: { in: ["global", ...(key ? [key] : [])] } } });
  return { ...defaults, ...(rows.find((row) => row.scope === "global")?.settings || {}),
    ...(rows.find((row) => row.scope === key)?.settings || {}) };
}

async function bookingAssessment(db, quote) {
  const settings = await settingsFor(db, quote.cityKey);
  if (!settings.enabled || quote.fare.currency !== "INR") return undefined;
  const feeMinor = minor(quote.fare.platformFeeMinor ?? 0, "platform fee");
  const collectTax = settings.taxSettlement === "all" ||
    (settings.taxSettlement === "platform_only" && quote.fare.taxBase === "platform_only");
  return {
    feeMinor, taxMinor: collectTax ? minor(quote.fare.taxMinor ?? 0, "tax") : 0,
    minimumAssignmentMinor: settings.minimumAssignmentMinor,
    taxSettlement: settings.taxSettlement, taxApproval: settings.taxApproval,
  };
}

function requirement(booking) {
  const assessment = booking.walletAssessment;
  if (!assessment) return { feeMinor: 0, taxMinor: 0, total: 0, minimum: 0, enabled: false };
  const { feeMinor, taxMinor, minimumAssignmentMinor } = assessment;
  const total = feeMinor + taxMinor;
  return { feeMinor, taxMinor, total, minimum: Math.max(total, minimumAssignmentMinor), enabled: true };
}

function walletAvailable(wallet) {
  return (wallet?.balanceMinor || 0) - (wallet?.reservedMinor || 0);
}

async function change(tx, wallet, balanceDelta, reservedDelta) {
  const balanceMinor = minor(wallet.balanceMinor + balanceDelta, "resulting wallet balance");
  const reservedMinor = minor(wallet.reservedMinor + reservedDelta, "resulting reserved balance");
  if (reservedMinor > balanceMinor) fail("Insufficient available wallet balance.", 409);
  const updated = await tx.transportWallet.updateMany({
    where: { vendorId: wallet.vendorId, version: wallet.version },
    data: { balanceMinor, reservedMinor, version: { increment: 1 } },
  });
  if (!updated.count) fail("Wallet changed. Refresh and retry.", 409);
  return { ...wallet, balanceMinor, reservedMinor, version: wallet.version + 1 };
}

function append(tx, { requestKey, booking, wallet, after, kind, amountMinor, admin, ...extra }) {
  return tx.transportWalletEntry.create({ data: {
    requestKey, vendorId: wallet.vendorId, bookingId: booking?.id, cityKey: booking?.cityKey,
    vehicleTypeId: booking?.vehicleTypeId, kind, amountMinor, beforeMinor: wallet.balanceMinor,
    afterMinor: after.balanceMinor, reservedMinor: after.reservedMinor, admin, ...extra,
  } });
}

async function reserveWallet(tx, booking, vendorId, assignmentId, admin) {
  const { feeMinor, taxMinor, total, minimum, enabled } = requirement(booking);
  if (!enabled || !minimum) return;
  const wallet = await tx.transportWallet.findUnique({ where: { vendorId } });
  if (!wallet?.active || walletAvailable(wallet) < minimum) {
    fail("Driver wallet has insufficient available balance or is inactive. Recharge or choose another driver.", 409);
  }
  if (!total) return;
  const after = await change(tx, wallet, 0, total);
  await tx.transportWalletHold.create({ data: { bookingId: booking.id, vendorId, feeMinor, taxMinor } });
  await append(tx, { requestKey: `reserve:${assignmentId}`, booking, wallet, after, kind: "reserve", amountMinor: total, admin });
}

async function settleWallet(tx, booking, assignment, admin, complete, remarks) {
  const hold = await tx.transportWalletHold.findUnique({ where: { bookingId: booking.id }, include: { wallet: true } });
  if (!hold) {
    if (complete && requirement(booking).total) fail("The booking has no wallet reservation. Review the assignment.", 409);
    return;
  }
  if (hold.vendorId !== assignment.vendorId) fail("The wallet reservation belongs to another driver.", 409);
  const { feeMinor, taxMinor } = hold;
  const total = feeMinor + taxMinor;
  await tx.transportWalletHold.delete({ where: { bookingId: booking.id } });
  if (!complete) {
    const after = await change(tx, hold.wallet, 0, -total);
    await append(tx, { requestKey: `release:${assignment.id}`, booking, wallet: hold.wallet, after,
      kind: "release", amountMinor: total, admin, remarks });
    return;
  }
  let wallet = hold.wallet;
  for (const [kind, amount] of [["fee", feeMinor], ["tax", taxMinor]]) {
    if (!amount) continue;
    const after = await change(tx, wallet, -amount, -amount);
    await append(tx, { requestKey: `${kind}:${booking.id}`, booking, wallet, after, kind, amountMinor: amount,
      feeRevenueMinor: kind === "fee" ? amount : 0, taxMinor: kind === "tax" ? amount : 0, admin, remarks });
    wallet = after;
  }
}

async function recharge(tx, input, admin, receipt) {
  const vendorId = minor(Number(input.vendorId), "driver", 1);
  const amountMinor = minor(Number(input.amountMinor), "recharge amount", 1);
  const idempotency = field(input.requestKey, "request ID", 64);
  if (!["cash", "upi", "bank"].includes(input.paymentMethod)) fail("Select a payment method.");
  const cashWithoutReference = input.paymentMethod === "cash" && (input.paymentReference == null || input.paymentReference.trim?.() === "");
  const paymentReference = cashWithoutReference ? "CASH-" + idempotency : field(input.paymentReference, "payment reference", 100);
  const submission = await tx.transportWalletEntry.findUnique({ where: { submissionId: idempotency } });
  if (submission && (submission.vendorId !== vendorId || submission.amountMinor !== amountMinor ||
      submission.paymentMethod !== input.paymentMethod || submission.paymentReference !== paymentReference ||
      submission.paymentReceivedAt?.toISOString().slice(0, 10) !== input.paymentReceivedAt)) {
    fail("The request ID is already used by another recharge.", 409);
  }
  const receivedDate = field(input.paymentReceivedAt, "payment received date", 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedDate)) fail("Enter the payment received date.");
  const paymentReceivedAt = new Date(receivedDate + "T00:00:00.000Z");
  if (!Number.isFinite(paymentReceivedAt.getTime()) || paymentReceivedAt.toISOString().slice(0, 10) !== receivedDate ||
      receivedDate > new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date())) {
    fail("Enter a valid past or current payment received date.");
  }
  const requestKey = cashWithoutReference ? "cash-recharge:" + idempotency :
    "recharge:" + input.paymentMethod + ":" + paymentReference.toLowerCase();
  const retry = await tx.transportWalletEntry.findUnique({ where: { requestKey } });
  if (retry) {
    if (retry.vendorId !== vendorId || retry.amountMinor !== amountMinor || retry.paymentReceivedAt?.getTime() !== paymentReceivedAt.getTime()) {
      fail("This payment reference was already used for a different recharge.", 409);
    }
    return retry;
  }
  const vendor = await tx.vendor.findUnique({ where: { id: vendorId }, include: { transportVehicles: { take: 1, select: { id: true } } } });
  if (!vendor?.transportVehicles.length) fail("Transport driver not found.", 404);
  const settings = await settingsFor(tx, vendor.city);
  if (amountMinor < settings.minimumRechargeMinor) fail("Recharge is below the configured minimum.");
  const wallet = await tx.transportWallet.upsert({ where: { vendorId }, create: { vendorId }, update: {} });
  if (!wallet.active) fail("Activate the wallet before recharging.", 409);
  const after = await change(tx, wallet, amountMinor, 0);
  return append(tx, { requestKey, wallet, after, kind: "recharge", amountMinor, admin,
    cityKey: vendor.city?.toLowerCase(), paymentMethod: input.paymentMethod, paymentReference, paymentReceivedAt,
    remarks: field(input.remarks || "", "remarks", 240, false) || null, submissionId: idempotency,
    ...(receipt ? { receipt: { create: { mimeType: receipt.mimetype, bytes: receipt.buffer } } } : {}),
  });
}

async function adjust(tx, vendorId, input, admin) {
  const requestKey = "adjust:" + field(input.requestKey, "request ID", 64);
  const remarks = field(input.remarks, "reason");
  if (!["refund", "credit", "debit", "reversal"].includes(input.kind)) fail("Select a valid wallet action.");
  const retry = await tx.transportWalletEntry.findUnique({ where: { requestKey } });
  if (retry) {
    if (retry.vendorId !== vendorId || retry.kind !== input.kind || retry.remarks !== remarks ||
        (input.kind === "reversal" ? retry.reversalOfId !== input.entryId : retry.amountMinor !== input.amountMinor)) {
      fail("The request ID is already used by another transaction.", 409);
    }
    return retry;
  }
  const wallet = await tx.transportWallet.findUnique({ where: { vendorId } });
  if (!wallet) fail("Wallet not found.", 404);
  const source = input.kind === "reversal" ? await tx.transportWalletEntry.findUnique({
    where: { id: field(input.entryId, "reversal transaction", 64) }, include: { reversedBy: true, booking: true },
  }) : null;
  if (input.kind === "reversal" && (!source || source.vendorId !== vendorId || source.reversedBy || !["fee", "tax", "debit", "credit", "refund", "recharge"].includes(source.kind))) {
    fail("The transaction cannot be reversed.", 409);
  }
  const amountMinor = source?.amountMinor ?? minor(input.amountMinor, "amount", 1);
  const delta = source ? source.beforeMinor - source.afterMinor : input.kind === "credit" ? amountMinor : -amountMinor;
  if (delta < 0 && walletAvailable(wallet) < -delta) fail("Insufficient available wallet balance.", 409);
  const after = await change(tx, wallet, delta, 0);
  return append(tx, { requestKey, booking: source?.booking, wallet, after, admin, kind: input.kind, amountMinor, remarks,
    reversalOfId: source?.id, feeRevenueMinor: -(source?.feeRevenueMinor || 0), taxMinor: -(source?.taxMinor || 0),
  });
}

module.exports = { defaults, fail, minor, field, settingsInput, settingsFor, bookingAssessment,
  requirement, walletAvailable, reserveWallet, settleWallet, recharge, adjust };
