const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const express = require("express");
const { VENDOR_AGREEMENT_VERSION, VENDOR_AGREEMENT_CONTENT, VENDOR_AGREEMENT_HASH } = require("./vendor-agreement");

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const allowedTypes = new Set(["identity-front", "identity-back", "alternative-id", "pan", "shop-photo", "certificate"]);
const privateDir = path.resolve(process.env.VENDOR_PRIVATE_UPLOAD_DIR || path.join(__dirname, "..", "private", "vendor-documents"));
const limiter = new Map();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 8 },
});

function clean(value) { return String(value ?? "").trim(); }
function validIndianMobile(value) { return /^(?:\+91)?[6-9]\d{9}$/.test(clean(value).replace(/[ -]/g, "")); }
function normalizeMobile(value) {
  const valueText = clean(value).replace(/[ -]/g, "");
  return valueText.startsWith("+91") ? valueText.slice(3) : valueText;
}
function publicApplication(application) {
  return {
    id: application.id, reference: application.reference, status: application.status,
    fullName: application.fullName, businessName: application.businessName, mobileNumber: application.mobileNumber,
    whatsappNumber: application.whatsappNumber, email: application.email, categoryLabels: application.categoryLabels,
    city: application.city, documentStatus: application.documentStatus, mobileVerificationStatus: application.mobileVerificationStatus,
    agreementAcceptedAt: application.agreementAcceptedAt, createdAt: application.createdAt, updatedAt: application.updatedAt,
  };
}
function clientKey(req) { return req.ip || req.headers["x-forwarded-for"] || "unknown"; }
function allowSubmission(req) {
  const key = clientKey(req); const now = Date.now(); const recent = limiter.get(key) || [];
  const fresh = recent.filter((time) => now - time < 60 * 60 * 1000);
  if (fresh.length >= 5) return false;
  fresh.push(now); limiter.set(key, fresh); return true;
}
function fileSignature(buffer, mime) {
  if (mime === "application/pdf") return buffer.subarray(0, 4).toString() === "%PDF";
  if (mime === "image/jpeg") return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mime === "image/png") return buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  return false;
}
function parseCategories(value) {
  try { const parsed = JSON.parse(value || "[]"); return Array.isArray(parsed) ? parsed.map(clean).filter(Boolean).slice(0, 10) : []; } catch (_) { return clean(value).split(",").map(clean).filter(Boolean).slice(0, 10); }
}
function validateFields(body) {
  const required = ["fullName", "serviceDescription", "state", "district", "city", "address", "pinCode", "serviceArea", "identityProofType"];
  for (const field of required) if (!clean(body[field])) return `The ${field} field is required.`;
  if (!validIndianMobile(body.mobileNumber) || !validIndianMobile(body.whatsappNumber)) return "Enter valid Indian 10-digit mobile and WhatsApp numbers.";
  if (!/^\d{6}$/.test(clean(body.pinCode))) return "Enter a valid 6-digit PIN code.";
  if (!parseCategories(body.categoryLabels).length) return "Select at least one service category.";
  if (String(body.agreementAccepted).toLowerCase() !== "true") return "You must accept the Vendor Agreement.";
  if (!new Set(["aadhaar", "pan", "driving-licence", "voter-id", "passport"]).has(clean(body.identityProofType))) return "Select a valid identity proof type.";
  return null;
}
async function ensureAgreement(prisma) {
  let agreement = await prisma.vendorAgreementVersion.findFirst({ where: { version: VENDOR_AGREEMENT_VERSION } });
  if (!agreement) agreement = await prisma.vendorAgreementVersion.create({ data: { version: VENDOR_AGREEMENT_VERSION, title: "TownNeed Vendor & Service Provider Agreement", content: VENDOR_AGREEMENT_CONTENT, contentHash: VENDOR_AGREEMENT_HASH, published: false, createdBy: "system-draft" } });
  return agreement;
}
function auditData(application, action, actor, reason, oldValues, newValues) {
  return { applicationId: application.id, action, actor, reason: reason || null, oldValues: oldValues || undefined, newValues: newValues || undefined };
}

function createVendorRegistrationRouter(requireAdminSession) {
  const router = express.Router();
  router.get("/api/v1/vendor-agreement/current", async (req, res, next) => {
    try {
      const agreement = await ensureAgreement(req.app.locals.prisma);
      res.json({ data: { id: agreement.id, version: agreement.version, title: agreement.title, effectiveDate: agreement.effectiveDate, content: agreement.content, contentHash: agreement.contentHash, published: agreement.published, draftWarning: !agreement.published } });
    } catch (error) { next(error); }
  });

  router.post("/api/v1/vendor-registrations", upload.any(), async (req, res, next) => {
    try {
      if (!allowSubmission(req)) return res.status(429).json({ error: "Too many applications from this network. Please try again later." });
      const validationError = validateFields(req.body || {});
      if (validationError) return res.status(400).json({ error: validationError });
      const prisma = req.app.locals.prisma;
      const agreement = await ensureAgreement(prisma);
      const mobile = normalizeMobile(req.body.mobileNumber); const whatsapp = normalizeMobile(req.body.whatsappNumber);
      const duplicate = await prisma.vendorRegistrationApplication.findFirst({ where: { OR: [{ mobileNumber: mobile }, { whatsappNumber: whatsapp }], status: { notIn: ["rejected"] } } });
      if (duplicate) return res.status(409).json({ error: "An active or pending application already exists for this contact number." });
      const files = req.files || [];
      for (const file of files) {
        const documentType = clean(file.fieldname).replace(/^document-/, "");
        if (!allowedTypes.has(documentType) || !fileSignature(file.buffer, file.mimetype)) return res.status(400).json({ error: `Invalid document file for ${documentType}. Use JPG, PNG or PDF.` });
      }
      fs.mkdirSync(privateDir, { recursive: true });
      const reference = `VND-${new Date().getUTCFullYear()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
      const created = await prisma.$transaction(async (tx) => {
        const application = await tx.vendorRegistrationApplication.create({ data: {
          reference, fullName: clean(req.body.fullName), mobileNumber: mobile, whatsappNumber: whatsapp,
          email: clean(req.body.email) || null, businessName: clean(req.body.businessName) || null,
          categoryLabels: parseCategories(req.body.categoryLabels), serviceDescription: clean(req.body.serviceDescription),
          workExperience: clean(req.body.workExperience) || null, state: clean(req.body.state), district: clean(req.body.district),
          city: clean(req.body.city), address: clean(req.body.address), pinCode: clean(req.body.pinCode), serviceArea: clean(req.body.serviceArea),
          gstNumber: clean(req.body.gstNumber) || null, identityProofType: clean(req.body.identityProofType), agreementVersionId: agreement.id,
          agreementAcceptedName: clean(req.body.fullName), agreementAcceptedContact: mobile, agreementAcceptedAt: new Date(), agreementContentHash: agreement.contentHash,
          agreementAcceptance: { create: { versionId: agreement.id, contentSnapshot: agreement.content, contentHash: agreement.contentHash, applicantName: clean(req.body.fullName), contact: mobile, accepted: true, ipAddress: clientKey(req), userAgent: req.get("user-agent") || null } },
        } });
        await tx.vendorApplicationAuditLog.create({ data: auditData(application, "submitted", "public", null, null, { status: "pending" }) });
        const docRows = [];
        for (const file of files) {
          const documentType = clean(file.fieldname).replace(/^document-/, "");
          const sha256 = crypto.createHash("sha256").update(file.buffer).digest("hex");
          const safeFile = `${application.id}-${crypto.randomBytes(8).toString("hex")}${path.extname(file.originalname).toLowerCase() || ".bin"}`;
          const storagePath = path.join(privateDir, safeFile); fs.writeFileSync(storagePath, file.buffer);
          docRows.push({ applicationId: application.id, documentType, originalName: path.basename(file.originalname), storagePath: safeFile, mimeType: file.mimetype, sizeBytes: file.size, sha256 });
        }
        if (docRows.length) await tx.vendorApplicationDocument.createMany({ data: docRows });
        return application;
      });
      return res.status(201).json({ data: { reference: created.reference, status: created.status, message: "Application submitted successfully. Keep this reference for follow-up." } });
    } catch (error) { if (error.code === "LIMIT_FILE_SIZE") return res.status(400).json({ error: "Each document must be 5 MB or smaller." }); next(error); }
  });

  router.get("/api/v1/admin/vendor-registrations", async (req, res, next) => {
    try { if (!await requireAdminSession(req, res)) return; const prisma = req.app.locals.prisma; const search = clean(req.query.search); const where = {};
      if (req.query.status) where.status = clean(req.query.status); if (req.query.city) where.city = clean(req.query.city);
      if (search) where.OR = [{ reference: { contains: search, mode: "insensitive" } }, { fullName: { contains: search, mode: "insensitive" } }, { mobileNumber: { contains: search } }, { whatsappNumber: { contains: search } }];
      const page = Math.max(1, Number(req.query.page) || 1); const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize) || 20));
      const [items, total] = await prisma.$transaction([prisma.vendorRegistrationApplication.findMany({ where, include: { documents: true, agreementVersion: { select: { version: true } } }, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }), prisma.vendorRegistrationApplication.count({ where })]);
      res.json({ data: items.map((item) => ({ ...publicApplication(item), agreementVersion: item.agreementVersion.version, documents: item.documents.map((doc) => ({ id: doc.id, type: doc.documentType, name: doc.originalName, status: doc.status, sizeBytes: doc.sizeBytes })) })), pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) } });
    } catch (error) { next(error); }
  });
  router.get("/api/v1/admin/vendor-registrations/:id", async (req, res, next) => {
    try { if (!await requireAdminSession(req, res)) return; const item = await req.app.locals.prisma.vendorRegistrationApplication.findUnique({ where: { id: req.params.id }, include: { documents: true, agreementVersion: true, agreementAcceptance: true, auditLogs: { orderBy: { createdAt: "desc" } } } }); if (!item) return res.status(404).json({ error: "Application not found" }); res.json({ data: { ...item, documents: item.documents.map(({ storagePath, ...doc }) => doc) } }); } catch (error) { next(error); }
  });
  router.get("/api/v1/admin/vendor-registrations/:id/documents/:documentId", async (req, res, next) => {
    try { if (!await requireAdminSession(req, res)) return; const doc = await req.app.locals.prisma.vendorApplicationDocument.findFirst({ where: { id: req.params.documentId, applicationId: req.params.id } }); if (!doc) return res.status(404).json({ error: "Document not found" }); const filePath = path.join(privateDir, path.basename(doc.storagePath)); if (!fs.existsSync(filePath)) return res.status(404).json({ error: "Document file not found" }); res.type(doc.mimeType).sendFile(filePath); } catch (error) { next(error); }
  });
  router.patch("/api/v1/admin/vendor-registrations/:id", async (req, res, next) => {
    try { const session = await requireAdminSession(req, res); if (!session) return; const prisma = req.app.locals.prisma; const current = await prisma.vendorRegistrationApplication.findUnique({ where: { id: req.params.id } }); if (!current) return res.status(404).json({ error: "Application not found" }); const action = clean(req.body.action).toLowerCase(); const reason = clean(req.body.reason); const actor = session.email || "admin";
      const allowed = ["under_review", "correction_required", "approved", "rejected", "verify_document", "verify_mobile"]; if (!allowed.includes(action)) return res.status(400).json({ error: "Unsupported review action" });
      if (["correction_required", "rejected"].includes(action) && reason.length < 5) return res.status(400).json({ error: "A correction or rejection reason is required." });
      if (action === "approved") { if (current.status === "approved") return res.json({ data: publicApplication(current), idempotent: true }); const full = await prisma.vendorRegistrationApplication.findUnique({ where: { id: current.id }, include: { documents: true, agreementAcceptance: true } }); if (!full.documents.length) return res.status(400).json({ error: "At least one verification document is required before approval." }); if (full.documentStatus !== "verified" || full.mobileVerificationStatus !== "verified") return res.status(400).json({ error: "Verify documents and mobile contact before approval." }); if (!full.agreementAcceptance?.accepted) return res.status(400).json({ error: "Accepted agreement evidence is required before approval." });
        const result = await prisma.$transaction(async (tx) => { const vendorName = full.businessName || full.fullName; const vendor = await tx.vendor.create({ data: { name: vendorName, category: full.categoryLabels[0] || "General", subcategories: full.categoryLabels.slice(1), city: full.city, zone: full.district, rating: 0, jobs: 0, status: "offline", distanceKm: 0, price: 0, badge: "New vendor", mobileNumber: full.mobileNumber, whatsappNumber: full.whatsappNumber, email: full.email, address: full.address, serviceArea: full.serviceArea, availabilityStatus: "available" } }); const updated = await tx.vendorRegistrationApplication.update({ where: { id: full.id }, data: { status: "approved", approvedVendorId: vendor.id, approvedBy: actor, approvedAt: new Date(), reviewedBy: actor, reviewedAt: new Date() } }); await tx.vendorApplicationAuditLog.create({ data: auditData(full, "approved", actor, null, { status: full.status }, { status: "approved", vendorId: vendor.id }) }); return updated; }); return res.json({ data: publicApplication(result) }); }
      const nextStatus = action === "under_review" ? "under_review" : action === "correction_required" ? "correction_required" : action === "rejected" ? "rejected" : current.status; const data = { status: nextStatus, reviewedBy: actor, reviewedAt: new Date() }; if (action === "correction_required") data.correctionReason = reason; if (action === "rejected") data.rejectionReason = reason; if (action === "verify_document") data.documentStatus = clean(req.body.status) === "rejected" ? "rejected" : "verified"; if (action === "verify_mobile") data.mobileVerificationStatus = clean(req.body.status) === "rejected" ? "rejected" : "verified"; if (action === "add_note") { if (reason.length < 2) return res.status(400).json({ error: "A note is required." }); data.verificationNotes = reason; } const updated = await prisma.$transaction(async (tx) => { const item = await tx.vendorRegistrationApplication.update({ where: { id: current.id }, data }); await tx.vendorApplicationAuditLog.create({ data: auditData(current, action, actor, reason, { status: current.status, verificationNotes: current.verificationNotes }, data) }); return item; }); res.json({ data: publicApplication(updated) });
    } catch (error) { if (error.code === "P2002") return res.status(409).json({ error: "A vendor with this name already exists. Resolve the duplicate before approval." }); next(error); }
  });
  return router;
}

module.exports = { createVendorRegistrationRouter };
