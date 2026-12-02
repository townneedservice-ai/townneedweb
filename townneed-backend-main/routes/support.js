const express = require("express");
const multer = require("multer");
const path = require("node:path");
const crypto = require("node:crypto");

const { requireAuth, signGuestToken, signAdminToken, decodeUnverifiedPayload } = require("../lib/support/auth");
const supportDb = require("../lib/support/db");
const supportSocket = require("../lib/support/socket");
const asyncHandler = require("../lib/asyncHandler");

const VALID_CATEGORIES = [
  "Booking Issue",
  "Vendor Issue",
  "Payment Issue",
  "Cancellation",
  "Reschedule",
  "Technical Issue",
  "Complaint",
  "Suggestion",
  "Other",
];

const VALID_PRIORITIES = ["Low", "Medium", "High", "Urgent"];
const VALID_STATUSES = ["Open", "In Progress", "Waiting for Customer", "Resolved", "Closed"];

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif", "application/pdf"];

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE_BYTES } });

function viewerSenderType(role) {
  return role === "admin" ? "admin" : "customer";
}

const router = express.Router();

router.post("/auth/guest", (req, res) => {
  const body = req.body || {};
  const guestId = typeof body.guestId === "string" && body.guestId.trim() ? body.guestId.trim() : `guest_${crypto.randomUUID()}`;
  const token = signGuestToken(guestId);
  res.json({ token, guestId });
});

router.post("/auth/admin", (req, res) => {
  const body = req.body || {};
  const adminToken = typeof body.adminToken === "string" ? body.adminToken : "";
  const payload = decodeUnverifiedPayload(adminToken);

  if (!payload || payload.role !== "admin") {
    return res.status(403).json({ error: "Not authorized as an admin." });
  }

  if (payload.exp && Date.now() >= payload.exp * 1000) {
    return res.status(401).json({ error: "Admin session expired." });
  }

  const token = signAdminToken({ email: payload.email, name: payload.name });
  res.json({ token, email: payload.email, name: payload.name });
});

router.get("/tickets", asyncHandler(async (req, res) => {
  const auth = requireAuth(req);
  if (!auth) return res.status(401).json({ error: "Unauthorized." });

  if (auth.role === "admin") {
    const tickets = await supportDb.listAllTickets({
      search: req.query.search || "",
      status: req.query.status || "all",
      category: req.query.category || "all",
      priority: req.query.priority || "all",
    });
    return res.json({ data: tickets });
  }

  const tickets = await supportDb.listTicketsForGuest(auth.sub);
  res.json({ data: tickets });
}));

router.post("/tickets", asyncHandler(async (req, res) => {
  const auth = requireAuth(req);
  if (!auth || auth.role !== "guest") return res.status(401).json({ error: "Unauthorized." });

  const body = req.body || {};
  const category = VALID_CATEGORIES.includes(body.category) ? body.category : "Other";
  const priority = VALID_PRIORITIES.includes(body.priority) ? body.priority : "Medium";
  const subject = String(body.subject || "").trim();
  const description = String(body.description || "").trim();

  if (!subject || !description) {
    return res.status(400).json({ error: "Subject and description are required." });
  }

  const ticket = await supportDb.createTicket({
    guestId: auth.sub,
    category,
    priority,
    subject,
    description,
    bookingId: body.bookingId ? String(body.bookingId) : null,
    customerName: body.customerName ? String(body.customerName) : null,
    contactNumber: body.contactNumber ? String(body.contactNumber) : null,
    vendorName: body.vendorName ? String(body.vendorName) : null,
    service: body.service ? String(body.service) : null,
  });

  supportSocket.emitToAdmins("ticket:new", ticket);
  res.status(201).json({ data: ticket });
}));

router.get("/tickets/:id", asyncHandler(async (req, res) => {
  const auth = requireAuth(req);
  if (!auth) return res.status(401).json({ error: "Unauthorized." });

  const ticket = await supportDb.getTicketById(req.params.id);
  if (!ticket) return res.status(404).json({ error: "Ticket not found." });
  if (auth.role === "guest" && ticket.guestId !== auth.sub) return res.status(404).json({ error: "Ticket not found." });

  const history = await supportDb.getStatusHistory(req.params.id);
  res.json({ data: { ...ticket, history } });
}));

router.put("/tickets/:id", asyncHandler(async (req, res) => {
  const auth = requireAuth(req);
  if (!auth || auth.role !== "admin") return res.status(401).json({ error: "Unauthorized." });

  const existing = await supportDb.getTicketById(req.params.id);
  if (!existing) return res.status(404).json({ error: "Ticket not found." });

  const body = req.body || {};
  const patch = {};

  if (body.status !== undefined) {
    if (!VALID_STATUSES.includes(body.status)) return res.status(400).json({ error: "Invalid status." });
    patch.status = body.status;
  }
  if (body.priority !== undefined) {
    if (!VALID_PRIORITIES.includes(body.priority)) return res.status(400).json({ error: "Invalid priority." });
    patch.priority = body.priority;
  }
  if (body.assignedAdmin !== undefined) {
    patch.assignedAdmin = body.assignedAdmin ? String(body.assignedAdmin) : null;
  }

  const updated = await supportDb.updateTicket(req.params.id, patch, auth.name || auth.sub);

  supportSocket.emitToTicket(req.params.id, "ticket:updated", updated);
  supportSocket.emitToAdmins("ticket:updated", updated);

  res.json({ data: updated });
}));

router.get("/tickets/:id/messages", asyncHandler(async (req, res) => {
  const auth = requireAuth(req);
  if (!auth) return res.status(401).json({ error: "Unauthorized." });

  const ticket = await supportDb.getTicketById(req.params.id);
  if (!ticket) return res.status(404).json({ error: "Ticket not found." });
  if (auth.role === "guest" && ticket.guestId !== auth.sub) return res.status(404).json({ error: "Ticket not found." });

  res.json({ data: await supportDb.listMessages(req.params.id) });
}));

router.post("/tickets/:id/messages", asyncHandler(async (req, res) => {
  const auth = requireAuth(req);
  if (!auth) return res.status(401).json({ error: "Unauthorized." });

  const ticket = await supportDb.getTicketById(req.params.id);
  if (!ticket) return res.status(404).json({ error: "Ticket not found." });
  if (auth.role === "guest" && ticket.guestId !== auth.sub) return res.status(404).json({ error: "Ticket not found." });

  const text = String((req.body || {}).body || "").trim();
  if (!text) return res.status(400).json({ error: "Message body is required." });

  const senderType = viewerSenderType(auth.role);
  const senderName = auth.role === "admin" ? auth.name || "TownNeed Support" : ticket.customerName || "Customer";
  const message = await supportDb.createMessage({ ticketId: req.params.id, senderType, senderName, body: text });

  supportSocket.emitToTicket(req.params.id, "message:new", message);
  supportSocket.emitToAdmins("ticket:activity", { ticketId: req.params.id, message });

  res.status(201).json({ data: message });
}));

router.post("/tickets/:id/upload", upload.single("file"), asyncHandler(async (req, res) => {
  const auth = requireAuth(req);
  if (!auth) return res.status(401).json({ error: "Unauthorized." });

  const id = req.params.id;
  const ticket = await supportDb.getTicketById(id);
  if (!ticket) return res.status(404).json({ error: "Ticket not found." });
  if (auth.role === "guest" && ticket.guestId !== auth.sub) return res.status(404).json({ error: "Ticket not found." });

  const file = req.file;
  const caption = String((req.body || {}).body || "").trim();

  if (!file) return res.status(400).json({ error: "No file provided." });
  if (!ALLOWED_TYPES.includes(file.mimetype)) {
    return res.status(400).json({ error: "Only JPG, PNG, WEBP, GIF images or PDF files are allowed." });
  }

  const senderType = viewerSenderType(auth.role);
  const senderName = auth.role === "admin" ? auth.name || "TownNeed Support" : ticket.customerName || "Customer";
  const message = await supportDb.createMessage({ ticketId: id, senderType, senderName, body: caption });

  const fs = require("node:fs/promises");
  const uploadDir = path.join(__dirname, "..", "public", "uploads", "support", id);
  await fs.mkdir(uploadDir, { recursive: true });

  const extension = path.extname(file.originalname || "") || "";
  const safeFileName = `${crypto.randomUUID()}${extension}`;
  const diskPath = path.join(uploadDir, safeFileName);
  await fs.writeFile(diskPath, file.buffer);

  const publicUrl = `/uploads/support/${id}/${safeFileName}`;

  const attachment = await supportDb.createAttachment({
    ticketId: id,
    messageId: message.id,
    fileName: file.originalname || safeFileName,
    filePath: publicUrl,
    mimeType: file.mimetype,
    size: file.size,
  });

  const fullMessage = await supportDb.getMessageById(message.id);

  supportSocket.emitToTicket(id, "message:new", fullMessage);
  supportSocket.emitToAdmins("ticket:activity", { ticketId: id, message: fullMessage });

  res.status(201).json({ data: { message: fullMessage, attachment } });
}));

router.get("/admin/stats", asyncHandler(async (req, res) => {
  const auth = requireAuth(req);
  if (!auth || auth.role !== "admin") return res.status(401).json({ error: "Unauthorized." });
  res.json({ data: await supportDb.getStats() });
}));

module.exports = router;
