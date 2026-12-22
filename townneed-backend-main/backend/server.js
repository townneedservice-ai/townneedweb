const { createServer } = require("http");
const dns = require("dns");
const { Server } = require("socket.io");
const { prisma } = require("./prisma");
const app = require("./app");
const { ensureCategoryTreeSchema, ensureVendorSchema, seedDatabase } = require("./data");
const { ensureCustomerAuthSchema, normalizeExistingBookingStatuses, verifyJwt } = require("./auth");
const support = require("./support");
const { processAutomaticAssignments } = require("./transport/auto-assignment");
const { startDriverTelegramPolling } = require("./transport/telegram-driver");

// On some Windows networks api.telegram.org advertises an IPv6 address that
// Node's fetch cannot route, while curl correctly falls back to IPv4. Prefer
// IPv4 for Telegram polling and message delivery.
dns.setDefaultResultOrder("ipv4first");

const port = Number.parseInt(process.env.PORT || "4000", 10);

function viewerSenderType(role) {
  return role === "admin" ? "admin" : "customer";
}

function socketHandler(fn) {
  return (...args) => {
    Promise.resolve(fn(...args)).catch((error) => {
      console.error("Socket handler error:", error);
    });
  };
}

async function start() {
  app.locals.prisma = prisma;

  // Production currently uses `prisma db push` during container startup.
  // Keep the wallet ledger append-only even when migrations are not replayed.
  await prisma.$executeRawUnsafe(`
    CREATE OR REPLACE FUNCTION townneed_prevent_transport_wallet_entry_mutation()
    RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      RAISE EXCEPTION 'Transport wallet ledger entries are immutable';
    END;
    $$;
  `);
  await prisma.$executeRawUnsafe(`DROP TRIGGER IF EXISTS transport_wallet_entry_immutable ON "TransportWalletEntry"`);
  await prisma.$executeRawUnsafe(`
    CREATE TRIGGER transport_wallet_entry_immutable
    BEFORE UPDATE OR DELETE ON "TransportWalletEntry"
    FOR EACH ROW EXECUTE FUNCTION townneed_prevent_transport_wallet_entry_mutation();
  `);

  await ensureCustomerAuthSchema(prisma);
  await normalizeExistingBookingStatuses(prisma);
  await ensureCategoryTreeSchema(prisma);
  await ensureVendorSchema(prisma);
  await seedDatabase(prisma);

  const configuredVendors = await prisma.vendor.findMany({
    where: { city: { not: null } },
    select: { city: true },
    distinct: ["city"],
    orderBy: { city: "asc" },
  });
  if (configuredVendors.length) {
    await prisma.city.createMany({
      data: configuredVendors.map(({ city }) => ({ key: city.toLowerCase(), name: city })),
      skipDuplicates: true,
    });
  }

  // Start polling only after the runtime schema/seed checks are complete.
  startDriverTelegramPolling(prisma);

  const httpServer = createServer(app);

  const io = new Server(httpServer, {
    path: "/api/support/socket",
    cors: {
      origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",").map((item) => item.trim()) : true,
    },
  });

  app.locals.io = io;

  const assignmentWorker = setInterval(() => {
    processAutomaticAssignments(prisma).catch((error) => console.error("[auto-assignment] worker failed:", error.message));
  }, 30_000);
  assignmentWorker.unref?.();

  let adminOnlineCount = 0;

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    const payload = token ? verifyJwt(token) : null;

    if (!payload) {
      next(new Error("unauthorized"));
      return;
    }

    socket.data.auth = payload;
    next();
  });

  io.on("connection", (socket) => {
    const auth = socket.data.auth;

    if (auth.role === "admin") {
      socket.join("admin:all");
      adminOnlineCount += 1;
    }

    socket.emit("admin:presence", { online: adminOnlineCount > 0 });

    socket.on(
      "join:ticket",
      socketHandler(async ({ ticketId } = {}) => {
        if (!ticketId) return;
        const ticket = await support.getTicketById(prisma, ticketId);
        if (!ticket) return;
        if (auth.role === "guest" && ticket.guestId !== auth.guestId) return;

        socket.join(`ticket:${ticketId}`);

        const seenAt = await support.markMessagesSeen(prisma, ticketId, viewerSenderType(auth.role));
        io.to(`ticket:${ticketId}`).emit("message:seen", { ticketId, seenAt, by: auth.role });
      })
    );

    socket.on(
      "message:send",
      socketHandler(async ({ ticketId, body } = {}) => {
        if (!ticketId || !body || !body.trim()) return;
        const ticket = await support.getTicketById(prisma, ticketId);
        if (!ticket) return;
        if (auth.role === "guest" && ticket.guestId !== auth.guestId) return;

        const senderType = viewerSenderType(auth.role);
        const senderName = auth.role === "admin" ? auth.name || "TownNeed Support" : ticket.customerName || "Customer";
        const message = await support.createMessage(prisma, { ticketId, senderType, senderName, body: body.trim() });

        io.to(`ticket:${ticketId}`).emit("message:new", message);
        io.to("admin:all").emit("ticket:activity", { ticketId, message });
      })
    );

    socket.on("typing", ({ ticketId, isTyping } = {}) => {
      if (!ticketId) return;
      socket.to(`ticket:${ticketId}`).emit("typing", {
        ticketId,
        isTyping: Boolean(isTyping),
        senderType: viewerSenderType(auth.role),
      });
    });

    socket.on(
      "ticket:read",
      socketHandler(async ({ ticketId } = {}) => {
        if (!ticketId) return;
        const ticket = await support.getTicketById(prisma, ticketId);
        if (!ticket) return;
        if (auth.role === "guest" && ticket.guestId !== auth.guestId) return;

        const readAt = await support.markMessagesRead(prisma, ticketId, viewerSenderType(auth.role));
        io.to(`ticket:${ticketId}`).emit("message:read", { ticketId, readAt, by: auth.role });
      })
    );

    socket.on("disconnect", () => {
      if (auth.role === "admin") {
        adminOnlineCount = Math.max(0, adminOnlineCount - 1);
      }
    });
  });

  httpServer.listen(port, () => {
    console.log(`TownNeed backend listening on http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error("Failed to start backend", error);
  process.exit(1);
});
