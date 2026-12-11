const { Router } = require("express");
const multer = require("multer");
const { TransportRequestError } = require("./transport-error");
const { defaults, fail, minor, field, settingsInput, settingsFor, walletAvailable, recharge, adjust } = require("./wallet");

const ledgerKinds = new Set(["recharge", "reserve", "release", "fee", "tax", "refund", "reversal", "credit", "debit"]);
const pageSize = 25;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 12 } }).single("receipt");

function pageOf(query) {
  const page = Math.min(100000, minor(Number(query.page || 1), "page", 1));
  return { page, skip: (page - 1) * pageSize };
}

function properDate(value, label) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail(`Enter a valid ${label}.`);
  const d = new Date(value + "T00:00:00.000Z");
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== value) fail(`Enter a valid ${label}.`);
  // Ledger filter dates are interpreted in the TownNeed business timezone.
  return new Date(d.getTime() - 19800000);
}

function ledgerFilter(query) {
  const where = {};
  if (query.kind) {
    if (!ledgerKinds.has(query.kind)) fail("Select a valid transaction type.");
    where.kind = query.kind;
  }
  if (query.vendorId) where.vendorId = minor(Number(query.vendorId), "driver", 1);
  if (query.cityKey) where.cityKey = field(query.cityKey, "city", 100);
  if (query.vehicleTypeId) where.vehicleTypeId = minor(Number(query.vehicleTypeId), "vehicle type", 1);
  if (query.from || query.to) {
    where.createdAt = {};
    if (query.from) where.createdAt.gte = properDate(query.from, "start date");
    if (query.to) where.createdAt.lt = new Date(properDate(query.to, "end date").getTime() + 86400000);
    if (where.createdAt.lt && where.createdAt.gte && where.createdAt.lt <= where.createdAt.gte) fail("Invalid date range.");
  }
  if (query.q) {
    const q = field(query.q, "search", 120);
    where.OR = [
      ...["id", "bookingId", "paymentReference", "admin"].map((key) => ({ [key]: { contains: q, mode: "insensitive" } })),
      { wallet: { vendor: { name: { contains: q, mode: "insensitive" } } } },
    ];
  }
  return where;
}

const ledgerRelations = {
  wallet: { select: { vendor: { select: { id: true, name: true } } } },
  receipt: { select: { entryId: true, mimeType: true } },
};

function cleanCsv(value) {
  const raw = String(value ?? "");
  const safe = /^\s*[=+@-]|^[\t\r\n]/.test(raw) ? "'" + raw : raw;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function safeReceipt(file) {
  if (!file) return null;
  const head = file.buffer.subarray(0, 8);
  const mime = file.mimetype;
  if (mime === "application/pdf" && head.toString("ascii").startsWith("%PDF-")) return file;
  if (mime === "image/png" && head.equals(Buffer.from("89504e470d0a1a0a", "hex"))) return file;
  if (mime === "image/jpeg" && head[0] === 255 && head[1] === 216 && head[2] === 255) return file;
  fail("Upload a PDF, PNG, or JPG receipt.");
}

function tx(db, action) {
  return db.$transaction(action, { isolationLevel: "Serializable" });
}

function walletRouter(requireAdminSession) {
  const router = Router();
  const handle = (action, multipart = false) => async (req, res, next) => {
    try {
      const admin = await requireAdminSession(req, res);
      if (!admin) return;
      if (multipart) await new Promise((resolve, reject) => upload(req, res, (error) => error ? reject(error) : resolve()));
      const data = await action(req.app.locals.prisma, req, res, admin.email || admin.sub);
      if (!res.headersSent) res.set("Cache-Control", "no-store").json({ data });
    } catch (error) {
      if (error instanceof TransportRequestError) return res.status(error.status).json({ error: error.message });
      if (error instanceof multer.MulterError) return res.status(400).json({ error: "Upload one receipt up to 2 MB." });
      if (error.code === "P2025") return res.status(404).json({ error: "Wallet record not found." });
      if (["P2002", "P2034"].includes(error.code)) return res.status(409).json({ error: "Wallet changed or transaction already exists. Refresh and retry." });
      next(error);
    }
  };

  router.get("/settings", handle(async (db, req) => {
    const scope = req.query.cityKey ? field(req.query.cityKey, "city", 100) : "global";
    const saved = await db.transportWalletSettings.findUnique({ where: { scope } });
    return { scope, saved, settings: await settingsFor(db, scope === "global" ? null : scope), defaults };
  }));

  router.put("/settings", handle(async (db, req, _res, admin) => {
    const scope = req.body?.cityKey ? field(req.body.cityKey, "city", 100) : "global";
    if (scope !== "global" && !await db.city.findUnique({ where: { key: scope } })) fail("Select an existing city.", 404);
    const settings = settingsInput(req.body?.settings);
    return db.transportWalletSettings.upsert({ where: { scope }, update: { settings, updatedBy: admin },
      create: { scope, settings, updatedBy: admin } });
  }));

  router.get("/drivers", handle(async (db, req) => {
    const { page, skip } = pageOf(req.query);
    const vehicleTypeId = req.query.vehicleTypeId ? minor(Number(req.query.vehicleTypeId), "vehicle type", 1) : undefined;
    const where = { transportVehicles: { some: { vehicleTypeId } } };
    if (req.query.vendorId) where.id = minor(Number(req.query.vendorId), "driver", 1);
    if (req.query.cityKey) where.city = { equals: field(req.query.cityKey, "city", 100), mode: "insensitive" };
    if (req.query.status === "active") where.transportWallet = { is: { active: true } };
    if (req.query.status === "inactive") where.transportWallet = { is: { active: false } };
    if (req.query.status === "unfunded") where.transportWallet = { is: null };
    if (req.query.q) {
      const q = field(req.query.q, "search", 120);
      where.OR = ["name", "mobileNumber"].map((key) => ({ [key]: { contains: q, mode: "insensitive" } }));
    }
    const [vendors, count] = await Promise.all([
      db.vendor.findMany({ where, skip, take: pageSize, orderBy: [{ name: "asc" }, { id: "asc" }],
        select: { id: true, name: true, city: true, mobileNumber: true, whatsappNumber: true,
          transportVehicles: { select: { vehicleType: { select: { subcategory: { select: { label: true } } } } } },
          transportWallet: { include: { entries: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: { createdAt: true } } } },
        } }),
      db.vendor.count({ where }),
    ]);
    const vendorIds = vendors.map((vendor) => vendor.id);
    const [summaries, completed, policies] = await Promise.all([
      db.transportWalletEntry.groupBy({ by: ["vendorId", "kind"], where: { vendorId: { in: vendorIds } },
        _sum: { amountMinor: true, feeRevenueMinor: true, taxMinor: true } }),
      db.transportAssignment.groupBy({ by: ["vendorId"], where: { vendorId: { in: vendorIds },
        releaseReason: "Trip completed", booking: { status: "completed" } }, _count: { _all: true } }),
      db.transportWalletSettings.findMany({ where: { scope: { in: ["global", ...new Set(vendors.map((vendor) => vendor.city?.trim().toLowerCase()).filter(Boolean))] } } }),
    ]);
    const thresholds = new Map(policies.map((policy) => [policy.scope, policy.settings.lowBalanceMinor]));
    return { page, pageSize, count, rows: vendors.map(({ transportWallet, transportVehicles, ...vendor }) => ({
      ...vendor, vehicles: [...new Set(transportVehicles.map((vehicle) => vehicle.vehicleType.subcategory.label))],
      balanceMinor: transportWallet?.balanceMinor || 0, reservedMinor: transportWallet?.reservedMinor || 0,
      lowBalance: walletAvailable(transportWallet) < (thresholds.get(vendor.city?.trim().toLowerCase()) ?? thresholds.get("global") ?? defaults.lowBalanceMinor),
      availableMinor: walletAvailable(transportWallet), status: !transportWallet ? "unfunded" : transportWallet.active ? "active" : "inactive",
      lastTransactionAt: transportWallet?.entries[0]?.createdAt || null,
      completed: completed.find((row) => row.vendorId === vendor.id)?._count._all || 0,
      totals: summaries.filter((row) => row.vendorId === vendor.id).reduce((result, row) => ({
        ...result, [row.kind]: row._sum.amountMinor, feeNet: (result.feeNet || 0) + row._sum.feeRevenueMinor,
        taxNet: (result.taxNet || 0) + row._sum.taxMinor,
      }), {}),
    })) };
  }));

  router.patch("/drivers/:id/status", handle((db, req) => {
    if (typeof req.body?.active !== "boolean") fail("Select a wallet status.");
    return db.transportWallet.update({ where: { vendorId: minor(Number(req.params.id), "driver", 1) },
      data: { active: req.body.active, version: { increment: 1 } } });
  }));

  router.post("/recharges", handle((db, req, _res, admin) => tx(db, (client) =>
    recharge(client, req.body || {}, admin, safeReceipt(req.file))), true));

  router.post("/drivers/:id/adjustments", handle((db, req, _res, admin) => tx(db, (client) =>
    adjust(client, minor(Number(req.params.id), "driver", 1), req.body || {}, admin))));

  router.get("/ledger", handle(async (db, req) => {
    const { page, skip } = pageOf(req.query);
    const where = ledgerFilter(req.query);
    const [rows, count] = await Promise.all([
      db.transportWalletEntry.findMany({ where, include: ledgerRelations, skip, take: pageSize,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }] }),
      db.transportWalletEntry.count({ where }),
    ]);
    return { page, pageSize, count, rows };
  }));

  router.get("/ledger.csv", handle(async (db, req, res) => {
    const rows = await db.transportWalletEntry.findMany({ where: ledgerFilter(req.query), include: ledgerRelations,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 10001 });
    if (rows.length > 10000) fail("Narrow your filters to export up to 10,000 rows.", 422);
    const csv = [["Transaction ID", "Driver", "Booking ID", "Type", "Amount (paise)", "Previous", "Updated", "Reserved",
      "Payment method", "Payment reference", "Transaction date UTC", "Admin", "Remarks"], ...rows.map((row) => [
      row.id, row.wallet.vendor.name, row.bookingId, row.kind, row.amountMinor, row.beforeMinor, row.afterMinor,
      row.reservedMinor, row.paymentMethod, row.paymentReference, row.createdAt.toISOString(), row.admin, row.remarks,
    ])].map((row) => row.map(cleanCsv).join(",")).join("\r\n");
    res.set("Cache-Control", "no-store").attachment("transport-wallet-ledger.csv").type("text/csv").send(csv);
  }));

  router.get("/ledger/:id/receipt", handle(async (db, req, res) => {
    const id = field(req.params.id, "transaction", 64);
    const row = await db.transportWalletEntry.findUnique({ where: { id }, include: { receipt: true, wallet: ledgerRelations.wallet } });
    if (!row || row.kind !== "recharge") fail("Recharge receipt not found.", 404);
    res.set("Cache-Control", "no-store").set("X-Content-Type-Options", "nosniff");
    if (row.receipt && req.query.attachment === "1") {
      const extension = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg" }[row.receipt.mimeType];
      return res.attachment(`receipt-${id}.${extension}`).type(row.receipt.mimeType).send(Buffer.from(row.receipt.bytes));
    }
    res.attachment(`recharge-${id}.txt`).type("text/plain").send([
      "TownNeed transport wallet recharge", "Transaction: " + id, "Driver: " + row.wallet.vendor.name,
      "Amount (paise): " + row.amountMinor, "Payment method: " + row.paymentMethod, "Reference: " + row.paymentReference,
      "Date received: " + row.paymentReceivedAt.toISOString().slice(0, 10), "Recorded by: " + row.admin,
    ].join("\n"));
  }));

  router.get("/statements/:bookingId", handle(async (db, req) => {
    const booking = await db.transportBooking.findUnique({
      where: { id: field(req.params.bookingId, "booking", 64) },
      include: { walletEntries: { where: { kind: { in: ["fee", "tax", "reversal"] } }, include: {
        wallet: { include: { vendor: { select: { name: true, whatsappNumber: true } } } },
      } } },
    });
    const charged = booking?.walletEntries.find((entry) => entry.kind === "fee" || entry.kind === "tax");
    if (!charged || !booking.cashCollectedAt) fail("The wallet statement is available after wallet settlement and confirmed cash collection.", 404);
    const net = (key) => booking.walletEntries.reduce((sum, row) => sum + row[key], 0);
    return { bookingId: booking.id, customerFareMinor: booking.fare.totalMinor,
      platformFeeMinor: net("feeRevenueMinor"), taxMinor: net("taxMinor"), availableMinor: walletAvailable(charged.wallet),
      driver: charged.wallet.vendor };
  }));

  router.get("/revenue", handle((db, req) => tx(db, async (client) => {
    const range = ledgerFilter({ from: req.query.from, to: req.query.to }).createdAt || {};
    const from = range.gte || null;
    const to = range.lt || null;
    const [totals, summary, periods, groups, activeDrivers, completedBookings, lowBalance, holds] = await Promise.all([
      client.transportWallet.aggregate({ _sum: { balanceMinor: true, reservedMinor: true } }),
      client.$queryRaw`SELECT
        COALESCE(SUM("amountMinor") FILTER (WHERE kind = 'recharge' AND in_range),0)::text AS "rechargedMinor",
        COALESCE(SUM("feeRevenueMinor") FILTER (WHERE kind = 'fee' AND in_range),0)::text AS "earnedMinor",
        COALESCE(SUM("feeRevenueMinor") FILTER (WHERE in_range),0)::text AS "netRevenueMinor",
        COALESCE(SUM("taxMinor") FILTER (WHERE in_range),0)::text AS "taxMinor",
        COALESCE(SUM("amountMinor") FILTER (WHERE kind = 'refund' AND in_range),0)::text AS "refundedMinor",
        COALESCE(SUM("afterMinor"::bigint - "beforeMinor"),0)::text AS "ledgerLiabilityMinor"
        FROM (SELECT *, (${from}::timestamp IS NULL OR "createdAt" >= ${from}::timestamp)
          AND (${to}::timestamp IS NULL OR "createdAt" < ${to}::timestamp) AS in_range FROM "TransportWalletEntry") entries`,
      client.$queryRaw`SELECT p.period, date_trunc(p.period, e."createdAt" + interval '330 minutes')::date::text AS "starts",
        SUM(e."feeRevenueMinor")::text AS "netRevenueMinor", SUM(e."taxMinor")::text AS "taxMinor"
        FROM "TransportWalletEntry" e CROSS JOIN (VALUES ('day'), ('week'), ('month')) p(period)
        WHERE (e."feeRevenueMinor" <> 0 OR e."taxMinor" <> 0) AND e."createdAt" >= COALESCE(${from}::timestamp, (now() AT TIME ZONE 'UTC') - interval '12 months')
          AND (${to}::timestamp IS NULL OR e."createdAt" < ${to}::timestamp)
        GROUP BY p.period, 2 ORDER BY 2 DESC, p.period`,
      client.$queryRaw`SELECT "cityKey", "vehicleTypeId", "vendorId",
        SUM("feeRevenueMinor")::text AS "netRevenueMinor", SUM("taxMinor")::text AS "taxMinor"
        FROM "TransportWalletEntry" WHERE ("feeRevenueMinor" <> 0 OR "taxMinor" <> 0)
          AND (${from}::timestamp IS NULL OR "createdAt" >= ${from}::timestamp)
          AND (${to}::timestamp IS NULL OR "createdAt" < ${to}::timestamp)
        GROUP BY GROUPING SETS (("cityKey"), ("vehicleTypeId"), ("vendorId"))`,
      client.vendor.count({ where: { availabilityStatus: "available", transportVerification: "verified",
        transportVehicles: { some: { active: true, verification: "verified" } } } }),
      client.transportBooking.count({ where: { status: "completed",
        ...(from || to ? { history: { some: { toStatus: "completed", createdAt: range } } } : {}) } }),
      client.$queryRaw`SELECT count(*)::int AS count
        FROM "Vendor" v LEFT JOIN "TransportWallet" w ON w."vendorId"=v.id
        LEFT JOIN "TransportWalletSettings" global ON global.scope='global'
        LEFT JOIN "TransportWalletSettings" city ON city.scope=lower(trim(v.city))
        WHERE EXISTS (SELECT 1 FROM "TransportVehicle" x WHERE x."vendorId"=v.id AND x.active)
          AND COALESCE(w."balanceMinor"-w."reservedMinor",0)
          < COALESCE((city.settings->>'lowBalanceMinor')::int,(global.settings->>'lowBalanceMinor')::int,${defaults.lowBalanceMinor})`,
      client.$queryRaw`SELECT COALESCE(SUM("feeMinor"::bigint + "taxMinor"),0)::text AS "holdTotalMinor"
        FROM "TransportWalletHold"`,
    ]);
    const balanceMinor = totals._sum.balanceMinor ?? 0;
    const reservedMinor = totals._sum.reservedMinor ?? 0;
    const drivers = await client.vendor.findMany({ where: { id: { in: groups.flatMap(({ vendorId }) => vendorId ? [vendorId] : []) } },
      select: { id: true, name: true } });
    const driverNames = new Map(drivers.map((driver) => [driver.id, driver.name]));
    return { ...summary[0], balanceMinor, reservedMinor, holdTotalMinor: holds[0].holdTotalMinor,
      reconciled: String(balanceMinor) === summary[0].ledgerLiabilityMinor && String(reservedMinor) === holds[0].holdTotalMinor,
      completedBookings, activeDrivers, lowBalance: lowBalance[0].count, periods,
      groups: groups.map((group) => ({ ...group, vendorName: driverNames.get(group.vendorId) || null })) };
  })));

  return router;
}

module.exports = { walletRouter };
