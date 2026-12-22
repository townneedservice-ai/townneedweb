const { createHash, randomBytes } = require("node:crypto");
const { Router } = require("express");
const { sendTelegramMessage } = require("../telegram");
const { settleWallet } = require("./wallet");
const { offerNextDriver } = require("./auto-assignment");

function tokenHash(token) { return createHash("sha256").update(token).digest("hex"); }
function apiUrl(method) { return `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`; }

async function telegramCall(method, body, timeoutMs = 10000) {
  if (!process.env.TELEGRAM_BOT_TOKEN) return null;
  const response = await fetch(apiUrl(method), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.ok) throw new Error(payload?.description || `Telegram ${method} failed`);
  return payload.result;
}

async function configuredBotUsername() {
  const configured = String(process.env.TELEGRAM_BOT_USERNAME || "").replace(/^@/, "").trim();
  if (configured) {
    if (!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(configured)) {
      const failure = new Error("TELEGRAM_BOT_USERNAME must be the bot username from BotFather, for example TownNeedBookingBot. Do not use the bot display name or spaces.");
      failure.status = 503;
      throw failure;
    }
    return configured;
  }
  let bot;
  try { bot = await telegramCall("getMe"); } catch (error) {
    const failure = new Error("Telegram bot username is not configured, and Telegram could not be reached. Add TELEGRAM_BOT_USERNAME to the backend .env and restart the backend.");
    failure.status = 503;
    failure.cause = error;
    throw failure;
  }
  return String(bot?.username || "").trim();
}

function createDriverTelegramRouter(requireAdminSession) {
  const router = Router();
  router.post("/vendors/:id/telegram/connection-link", async (req, res, next) => {
    try {
      const admin = await requireAdminSession(req, res); if (!admin) return;
      const vendorId = Number(req.params.id);
      const vendor = await req.app.locals.prisma.vendor.findUnique({ where: { id: vendorId }, select: { id: true, name: true } });
      if (!vendor) return res.status(404).json({ error: "Transport driver not found." });
      const token = randomBytes(32).toString("base64url");
      const expiresAt = new Date(Date.now() + 30 * 60_000);
      await req.app.locals.prisma.transportTelegramConnectionToken.deleteMany({ where: { vendorId, usedAt: null } });
      await req.app.locals.prisma.transportTelegramConnectionToken.create({ data: { vendorId, tokenHash: tokenHash(token), expiresAt } });
      const username = await configuredBotUsername();
      if (!username) return res.status(503).json({ error: "Telegram bot username is not configured." });
      return res.json({ data: { vendorId, vendorName: vendor.name, link: `https://t.me/${username}?start=tn_${token}`, expiresAt } });
    } catch (error) { return res.status(error.status || 500).json({ error: error.message || "Unable to create Telegram connection link." }); }
  });

  router.post("/vendors/:id/telegram/disconnect", async (req, res, next) => {
    try {
      const admin = await requireAdminSession(req, res); if (!admin) return;
      const vendorId = Number(req.params.id);
      const data = await req.app.locals.prisma.transportDriverTelegram.update({ where: { vendorId }, data: { status: "disconnected", disconnectedAt: new Date(), lastError: null } });
      await req.app.locals.prisma.vendor.update({ where: { id: vendorId }, data: { automaticRideNotifications: false } });
      return res.json({ data });
    } catch (error) { next(error); }
  });
  return router;
}

async function handleDriverUpdate(prisma, update) {
  if (update.message?.text?.startsWith("/start")) {
    const payload = update.message.text.trim().split(/\s+/, 2)[1] || "";
    if (!payload.startsWith("tn_")) return;
    const token = payload.slice(3);
    const connectionToken = await prisma.transportTelegramConnectionToken.findUnique({ where: { tokenHash: tokenHash(token) } });
    if (!connectionToken || connectionToken.usedAt || connectionToken.expiresAt <= new Date()) {
      await sendTelegramMessage(String(update.message.chat.id), "This TownNeed connection link is expired or already used."); return;
    }
    const existing = await prisma.transportDriverTelegram.findFirst({ where: { telegramUserId: String(update.message.from.id), vendorId: { not: connectionToken.vendorId } } });
    if (existing) { await sendTelegramMessage(String(update.message.chat.id), "This Telegram account is already connected to another TownNeed driver."); return; }
    const vendor = await prisma.$transaction(async (tx) => {
      await tx.transportTelegramConnectionToken.update({ where: { id: connectionToken.id }, data: { usedAt: new Date() } });
      return tx.vendor.findUniqueOrThrow({ where: { id: connectionToken.vendorId }, select: { id: true, name: true } });
    });
    await prisma.transportDriverTelegram.upsert({ where: { vendorId: vendor.id }, create: { vendorId: vendor.id, telegramUserId: String(update.message.from.id), chatId: String(update.message.chat.id), username: update.message.from.username, status: "connected" }, update: { telegramUserId: String(update.message.from.id), chatId: String(update.message.chat.id), username: update.message.from.username, status: "connected", connectedAt: new Date(), disconnectedAt: null, lastError: null } });
    await sendTelegramMessage(String(update.message.chat.id), `Welcome to TownNeed Transport!\n\nHello ${vendor.name}, your Telegram account has been connected successfully.`);
    return;
  }
  const callback = update.callback_query;
  if (!callback?.data?.startsWith("tn_") || !callback.data.includes(":")) return;
  const [action, attemptId] = callback.data.split(":", 2);
  const connection = await prisma.transportDriverTelegram.findUnique({ where: { telegramUserId: String(callback.from.id) } });
  if (!connection || connection.status !== "connected") { await telegramCall("answerCallbackQuery", { callback_query_id: callback.id, text: "Telegram account is not connected.", show_alert: true }); return; }
  const result = await prisma.$transaction(async (tx) => {
    const attempt = await tx.transportAssignmentAttempt.findUnique({ where: { id: attemptId }, include: { booking: true, assignment: true } });
    if (!attempt || attempt.vendorId !== connection.vendorId || attempt.status !== "offered" || attempt.responseDeadline <= new Date() || attempt.booking.status !== "assigned" || attempt.assignment?.releasedAt) return null;
    if (action === "tn_accept") {
      await tx.transportAssignmentAttempt.update({ where: { id: attempt.id }, data: { status: "accepted", respondedAt: new Date() } });
      await tx.transportAssignment.update({ where: { id: attempt.assignmentId }, data: { confirmedAt: new Date(), channel: "telegram" } });
      await tx.transportBooking.update({ where: { id: attempt.bookingId, version: attempt.booking.version }, data: { status: "confirmed", version: { increment: 1 } } });
      return { action: "accepted", bookingId: attempt.bookingId };
    }
    if (action === "tn_decline") {
      await tx.transportAssignmentAttempt.update({ where: { id: attempt.id }, data: { status: "declined", respondedAt: new Date(), responseReason: "Driver declined" } });
      await settleWallet(tx, attempt.booking, attempt.assignment, "telegram-driver", false, "Driver declined");
      await tx.transportAssignment.update({ where: { id: attempt.assignmentId }, data: { releasedAt: new Date(), releaseReason: "Driver declined" } });
      await tx.transportReservation.deleteMany({ where: { assignmentId: attempt.assignmentId } });
      await tx.transportBooking.update({ where: { id: attempt.bookingId, version: attempt.booking.version }, data: { status: "requested", version: { increment: 1 } } });
      return { action: "declined", bookingId: attempt.bookingId };
    }
    return null;
  });
  await telegramCall("answerCallbackQuery", { callback_query_id: callback.id, text: result?.action === "accepted" ? "Ride accepted" : result?.action === "declined" ? "Ride declined" : "This ride is no longer available." });
  if (result?.action === "declined") await offerNextDriver(prisma, result.bookingId);
}

function startDriverTelegramPolling(prisma) {
  if (!process.env.TELEGRAM_BOT_TOKEN || process.env.TELEGRAM_DRIVER_POLLING === "false") return;
  let offset = 0;
  let busy = false;
  const poll = async () => {
    if (busy) return;
    busy = true;
    try {
      // Telegram holds this request for up to 20 seconds when there are no updates.
      // Keep the HTTP timeout longer than Telegram's long-poll timeout, otherwise
      // every poll is aborted locally before Telegram can return an empty result.
      const updates = await telegramCall("getUpdates", { offset, timeout: 20, allowed_updates: ["message", "callback_query"] }, 35000);
      for (const update of updates || []) { offset = Math.max(offset, update.update_id + 1); await handleDriverUpdate(prisma, update); }
    } catch (error) { console.error("[telegram-driver] polling failed:", error.message); }
    finally { busy = false; }
  };
  setInterval(poll, 1500);
  poll();
}

module.exports = { createDriverTelegramRouter, startDriverTelegramPolling };
