let io = null;
let adminOnlineCount = 0;

function setIO(instance) {
  io = instance;
}

function getIO() {
  return io;
}

function emitToTicket(ticketId, event, payload) {
  if (!io) return;
  io.to(`ticket:${ticketId}`).emit(event, payload);
}

function emitToAdmins(event, payload) {
  if (!io) return;
  io.to("admin:all").emit(event, payload);
}

function incrementAdminOnline() {
  adminOnlineCount += 1;
  if (io) io.emit("admin:presence", { online: true });
}

function decrementAdminOnline() {
  adminOnlineCount = Math.max(0, adminOnlineCount - 1);
  if (adminOnlineCount === 0 && io) io.emit("admin:presence", { online: false });
}

function isAdminOnline() {
  return adminOnlineCount > 0;
}

module.exports = {
  setIO,
  getIO,
  emitToTicket,
  emitToAdmins,
  incrementAdminOnline,
  decrementAdminOnline,
  isAdminOnline,
};
