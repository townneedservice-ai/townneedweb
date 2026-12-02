const { createServer } = require("node:http");
const express = require("express");
const cors = require("cors");
const path = require("node:path");
const multer = require("multer");
const { Server } = require("socket.io");

const { verifySupportToken } = require("./lib/support/auth");
const supportDb = require("./lib/support/db");
const supportSocket = require("./lib/support/socket");
const supportRoutes = require("./routes/support");
const whatsappRoutes = require("./routes/whatsapp");
const servicesRoutes = require("./routes/services");
const vendorsRoutes = require("./routes/vendors");
const adminVendorsRoutes = require("./routes/adminVendors");
const adminUploadsRoutes = require("./routes/adminUploads");

const port = Number(process.env.PORT) || 4001;
const corsOrigin = process.env.CORS_ORIGIN || "*";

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

const app = express();

app.use(cors({ origin: corsOrigin }));
app.use(express.json());
app.use("/uploads", express.static(path.join(__dirname, "public", "uploads")));

app.get("/health", (req, res) => res.json({ ok: true }));

app.use("/api/support", supportRoutes);
app.use("/api/whatsapp", whatsappRoutes);
app.use("/api/services", servicesRoutes);
app.use("/api/vendors", vendorsRoutes);
app.use("/api/v1/admin/vendors", adminVendorsRoutes);
app.use("/api/v1/admin/uploads", adminUploadsRoutes);

// eslint-disable-next-line no-unused-vars
app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({ error: "File must be 10MB or smaller." });
  }
  console.error(error);
  res.status(500).json({ error: "Unexpected server error." });
});

const httpServer = createServer(app);

const io = new Server(httpServer, {
  path: "/api/support/socket",
  cors: { origin: corsOrigin },
});

supportSocket.setIO(io);

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  const payload = token ? verifySupportToken(token) : null;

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
    supportSocket.incrementAdminOnline();
  }

  socket.emit("admin:presence", { online: supportSocket.isAdminOnline() });

  socket.on(
    "join:ticket",
    socketHandler(async ({ ticketId } = {}) => {
      if (!ticketId) return;
      const ticket = await supportDb.getTicketById(ticketId);
      if (!ticket) return;
      if (auth.role === "guest" && ticket.guestId !== auth.sub) return;

      socket.join(`ticket:${ticketId}`);

      const seenAt = await supportDb.markMessagesSeen(ticketId, viewerSenderType(auth.role));
      supportSocket.emitToTicket(ticketId, "message:seen", { ticketId, seenAt, by: auth.role });
    })
  );

  socket.on(
    "message:send",
    socketHandler(async ({ ticketId, body } = {}) => {
      if (!ticketId || !body || !body.trim()) return;
      const ticket = await supportDb.getTicketById(ticketId);
      if (!ticket) return;
      if (auth.role === "guest" && ticket.guestId !== auth.sub) return;

      const senderType = viewerSenderType(auth.role);
      const senderName = auth.role === "admin" ? auth.name || "TownNeed Support" : ticket.customerName || "Customer";
      const message = await supportDb.createMessage({ ticketId, senderType, senderName, body: body.trim() });

      supportSocket.emitToTicket(ticketId, "message:new", message);
      supportSocket.emitToAdmins("ticket:activity", { ticketId, message });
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
      const ticket = await supportDb.getTicketById(ticketId);
      if (!ticket) return;
      if (auth.role === "guest" && ticket.guestId !== auth.sub) return;

      const readAt = await supportDb.markMessagesRead(ticketId, viewerSenderType(auth.role));
      supportSocket.emitToTicket(ticketId, "message:read", { ticketId, readAt, by: auth.role });
    })
  );

  socket.on("disconnect", () => {
    if (auth.role === "admin") {
      supportSocket.decrementAdminOnline();
    }
  });
});

httpServer.listen(port, () => {
  console.log(`> TownNeed backend ready on http://localhost:${port}`);
});
