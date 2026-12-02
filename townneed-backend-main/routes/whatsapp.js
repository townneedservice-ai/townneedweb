const express = require("express");

const { requireAuth } = require("../lib/support/auth");
const whatsappDb = require("../lib/whatsapp/db");
const { sanitizeText, normalizeWhatsAppNumber, isValidWhatsAppNumber } = require("../lib/whatsapp/validate");
const asyncHandler = require("../lib/asyncHandler");

const router = express.Router();

router.get("/settings", asyncHandler(async (req, res) => {
  const settings = await whatsappDb.getSettings();

  if (!settings.enabled || !settings.whatsappNumber) {
    return res.json({ data: { ...settings, enabled: false } });
  }

  res.json({ data: settings });
}));

router.put("/settings", asyncHandler(async (req, res) => {
  const auth = requireAuth(req);
  if (!auth || auth.role !== "admin") return res.status(401).json({ error: "Unauthorized." });

  const body = req.body || {};
  const patch = {};

  if (body.enabled !== undefined) patch.enabled = Boolean(body.enabled);
  if (body.headerTitle !== undefined) patch.headerTitle = sanitizeText(body.headerTitle, { maxLength: 80 });
  if (body.headerSubtitle !== undefined) patch.headerSubtitle = sanitizeText(body.headerSubtitle, { maxLength: 120 });
  if (body.welcomeMessage !== undefined) patch.welcomeMessage = sanitizeText(body.welcomeMessage, { maxLength: 600 });
  if (body.messageTemplate !== undefined) patch.messageTemplate = sanitizeText(body.messageTemplate, { maxLength: 400 });
  if (body.position !== undefined) {
    if (!["bottom-right", "bottom-left"].includes(body.position)) {
      return res.status(400).json({ error: "Invalid widget position." });
    }
    patch.position = body.position;
  }
  if (body.bottomOffset !== undefined) {
    const value = Number(body.bottomOffset);
    if (!Number.isFinite(value) || value < 0 || value > 200) {
      return res.status(400).json({ error: "Bottom offset must be between 0 and 200." });
    }
    patch.bottomOffset = Math.round(value);
  }
  if (body.sideOffset !== undefined) {
    const value = Number(body.sideOffset);
    if (!Number.isFinite(value) || value < 0 || value > 200) {
      return res.status(400).json({ error: "Side offset must be between 0 and 200." });
    }
    patch.sideOffset = Math.round(value);
  }

  const currentSettings = await whatsappDb.getSettings();
  const willBeEnabled = patch.enabled !== undefined ? patch.enabled : currentSettings.enabled;
  const nextNumber =
    body.whatsappNumber !== undefined ? normalizeWhatsAppNumber(sanitizeText(body.whatsappNumber, { maxLength: 20 })) : undefined;

  if (nextNumber !== undefined) {
    if (willBeEnabled && !isValidWhatsAppNumber(nextNumber)) {
      return res.status(400).json({ error: "Enter a valid WhatsApp number in international format, e.g. +91 9876543210." });
    }
    patch.whatsappNumber = nextNumber;
  } else if (willBeEnabled && !isValidWhatsAppNumber(normalizeWhatsAppNumber(currentSettings.whatsappNumber))) {
    return res.status(400).json({ error: "WhatsApp number is required to enable this feature." });
  }

  const updated = await whatsappDb.updateSettings(patch);
  res.json({ data: updated });
}));

router.post("/quick-buttons", asyncHandler(async (req, res) => {
  const auth = requireAuth(req);
  if (!auth || auth.role !== "admin") return res.status(401).json({ error: "Unauthorized." });

  const body = req.body || {};
  const label = sanitizeText(body.label, { maxLength: 40 });
  if (!label) return res.status(400).json({ error: "Label is required." });

  const button = await whatsappDb.createQuickButton({
    emoji: sanitizeText(body.emoji, { maxLength: 8 }),
    label,
    serviceName: body.serviceName ? sanitizeText(body.serviceName, { maxLength: 60 }) : null,
    customMessage: body.customMessage ? sanitizeText(body.customMessage, { maxLength: 300 }) : null,
  });

  res.status(201).json({ data: button });
}));

router.put("/quick-buttons/reorder", asyncHandler(async (req, res) => {
  const auth = requireAuth(req);
  if (!auth || auth.role !== "admin") return res.status(401).json({ error: "Unauthorized." });

  const body = req.body || {};
  if (!Array.isArray(body.order) || body.order.some((id) => typeof id !== "string")) {
    return res.status(400).json({ error: "order must be an array of button ids." });
  }

  const updated = await whatsappDb.reorderQuickButtons(body.order);
  res.json({ data: updated });
}));

router.put("/quick-buttons/:id", asyncHandler(async (req, res) => {
  const auth = requireAuth(req);
  if (!auth || auth.role !== "admin") return res.status(401).json({ error: "Unauthorized." });

  const body = req.body || {};
  const patch = {};
  if (body.emoji !== undefined) patch.emoji = sanitizeText(body.emoji, { maxLength: 8 });
  if (body.label !== undefined) {
    const label = sanitizeText(body.label, { maxLength: 40 });
    if (!label) return res.status(400).json({ error: "Label is required." });
    patch.label = label;
  }
  if (body.serviceName !== undefined) patch.serviceName = body.serviceName ? sanitizeText(body.serviceName, { maxLength: 60 }) : null;
  if (body.customMessage !== undefined) patch.customMessage = body.customMessage ? sanitizeText(body.customMessage, { maxLength: 300 }) : null;

  const updated = await whatsappDb.updateQuickButton(req.params.id, patch);
  if (!updated) return res.status(404).json({ error: "Quick button not found." });

  res.json({ data: updated });
}));

router.delete("/quick-buttons/:id", asyncHandler(async (req, res) => {
  const auth = requireAuth(req);
  if (!auth || auth.role !== "admin") return res.status(401).json({ error: "Unauthorized." });

  await whatsappDb.deleteQuickButton(req.params.id);
  res.json({ data: { id: req.params.id } });
}));

module.exports = router;
