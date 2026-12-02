const crypto = require("crypto");

function newTicketId() {
  return `TN-T-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

const LATEST_MESSAGE_INCLUDE = {
  messages: {
    orderBy: { createdAt: "desc" },
    take: 1,
  },
};

function toTicket(ticket) {
  if (!ticket) return null;
  const latest = ticket.messages && ticket.messages[0];
  return {
    id: ticket.id,
    bookingId: ticket.bookingId,
    category: ticket.category,
    subject: ticket.subject,
    description: ticket.description,
    priority: ticket.priority,
    status: ticket.status,
    guestId: ticket.guestId,
    customerName: ticket.customerName,
    contactNumber: ticket.contactNumber,
    vendorName: ticket.vendorName,
    service: ticket.service,
    assignedAdmin: ticket.assignedAdmin,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
    lastMessage: latest ? { body: latest.body, senderType: latest.senderType, createdAt: latest.createdAt } : null,
  };
}

function toAttachment(attachment) {
  if (!attachment) return null;
  return {
    id: attachment.id,
    ticketId: attachment.ticketId,
    messageId: attachment.messageId,
    fileName: attachment.fileName,
    filePath: attachment.filePath,
    mimeType: attachment.mimeType,
    size: attachment.size,
    createdAt: attachment.createdAt,
  };
}

function toMessage(message) {
  if (!message) return null;
  return {
    id: message.id,
    ticketId: message.ticketId,
    senderType: message.senderType,
    senderName: message.senderName,
    body: message.body,
    createdAt: message.createdAt,
    readAt: message.readAt,
    seenAt: message.seenAt,
    attachments: (message.attachments || []).map(toAttachment),
  };
}

async function createTicket(prisma, payload) {
  const id = newTicketId();

  await prisma.supportTicket.create({
    data: {
      id,
      bookingId: payload.bookingId || null,
      category: payload.category,
      subject: payload.subject,
      description: payload.description,
      priority: payload.priority || "Medium",
      status: "Open",
      guestId: payload.guestId,
      customerName: payload.customerName || null,
      contactNumber: payload.contactNumber || null,
      vendorName: payload.vendorName || null,
      service: payload.service || null,
    },
  });

  await addStatusHistory(prisma, id, null, "Open", payload.customerName || "Customer");

  return getTicketById(prisma, id);
}

async function getTicketById(prisma, id) {
  const ticket = await prisma.supportTicket.findUnique({ where: { id }, include: LATEST_MESSAGE_INCLUDE });
  return toTicket(ticket);
}

async function listTicketsForGuest(prisma, guestId) {
  const tickets = await prisma.supportTicket.findMany({
    where: { guestId },
    orderBy: { updatedAt: "desc" },
    include: LATEST_MESSAGE_INCLUDE,
  });
  return tickets.map(toTicket);
}

async function listAllTickets(prisma, { search = "", status = "all", category = "all", priority = "all" } = {}) {
  const tickets = await prisma.supportTicket.findMany({
    orderBy: { updatedAt: "desc" },
    include: LATEST_MESSAGE_INCLUDE,
  });
  const normalizedQuery = search.trim().toLowerCase();

  return tickets
    .map(toTicket)
    .filter((ticket) => {
      const matchesQuery =
        !normalizedQuery ||
        [ticket.id, ticket.subject, ticket.customerName, ticket.bookingId, ticket.vendorName]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(normalizedQuery));
      const matchesStatus = status === "all" || ticket.status === status;
      const matchesCategory = category === "all" || ticket.category === category;
      const matchesPriority = priority === "all" || ticket.priority === priority;
      return matchesQuery && matchesStatus && matchesCategory && matchesPriority;
    });
}

async function updateTicket(prisma, id, patch, changedBy) {
  const current = await prisma.supportTicket.findUnique({ where: { id } });
  if (!current) return null;

  const next = {
    priority: patch.priority ?? current.priority,
    status: patch.status ?? current.status,
    assignedAdmin: patch.assignedAdmin !== undefined ? patch.assignedAdmin : current.assignedAdmin,
  };

  await prisma.supportTicket.update({ where: { id }, data: next });

  if (patch.status && patch.status !== current.status) {
    await addStatusHistory(prisma, id, current.status, patch.status, changedBy || "Admin");
  }

  return getTicketById(prisma, id);
}

async function touchTicket(prisma, id) {
  await prisma.supportTicket.update({ where: { id }, data: { updatedAt: new Date() } });
}

async function addStatusHistory(prisma, ticketId, oldStatus, newStatus, changedBy) {
  await prisma.ticketStatusHistory.create({
    data: {
      ticketId,
      oldStatus,
      newStatus,
      changedBy: changedBy || "System",
    },
  });
}

async function getStatusHistory(prisma, ticketId) {
  const rows = await prisma.ticketStatusHistory.findMany({
    where: { ticketId },
    orderBy: { changedAt: "asc" },
  });

  return rows.map((row) => ({
    id: row.id,
    ticket_id: row.ticketId,
    old_status: row.oldStatus,
    new_status: row.newStatus,
    changed_by: row.changedBy,
    changed_at: row.changedAt,
  }));
}

async function createMessage(prisma, { ticketId, senderType, senderName, body }) {
  const message = await prisma.ticketMessage.create({
    data: {
      ticketId,
      senderType,
      senderName: senderName || null,
      body: body || "",
    },
  });

  await touchTicket(prisma, ticketId);

  return getMessageById(prisma, message.id);
}

async function getMessageById(prisma, id) {
  const message = await prisma.ticketMessage.findUnique({ where: { id }, include: { attachments: true } });
  return toMessage(message);
}

async function listMessages(prisma, ticketId) {
  const messages = await prisma.ticketMessage.findMany({
    where: { ticketId },
    orderBy: { createdAt: "asc" },
    include: { attachments: true },
  });
  return messages.map(toMessage);
}

async function markMessagesSeen(prisma, ticketId, seenBySenderTypeOtherThan) {
  const timestamp = new Date();
  await prisma.ticketMessage.updateMany({
    where: { ticketId, senderType: { not: seenBySenderTypeOtherThan }, seenAt: null },
    data: { seenAt: timestamp },
  });
  return timestamp.toISOString();
}

async function markMessagesRead(prisma, ticketId, readBySenderTypeOtherThan) {
  const timestamp = new Date();
  await prisma.ticketMessage.updateMany({
    where: { ticketId, senderType: { not: readBySenderTypeOtherThan }, readAt: null },
    data: { readAt: timestamp },
  });
  return timestamp.toISOString();
}

async function createAttachment(prisma, { ticketId, messageId, fileName, filePath, mimeType, size }) {
  const attachment = await prisma.ticketAttachment.create({
    data: {
      ticketId,
      messageId: messageId || null,
      fileName,
      filePath,
      mimeType: mimeType || null,
      size: size || 0,
    },
  });
  return toAttachment(attachment);
}

async function getStats(prisma) {
  const now = new Date();
  const startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const startOfNextDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000);

  const [total, open, inProgress, resolved, waiting, today] = await Promise.all([
    prisma.supportTicket.count(),
    prisma.supportTicket.count({ where: { status: "Open" } }),
    prisma.supportTicket.count({ where: { status: "In Progress" } }),
    prisma.supportTicket.count({ where: { status: { in: ["Resolved", "Closed"] } } }),
    prisma.supportTicket.count({ where: { status: "Waiting for Customer" } }),
    prisma.supportTicket.count({ where: { createdAt: { gte: startOfDay, lt: startOfNextDay } } }),
  ]);

  return { total, open, inProgress, waiting, resolved, today };
}

module.exports = {
  newTicketId,
  createTicket,
  getTicketById,
  listTicketsForGuest,
  listAllTickets,
  updateTicket,
  getStatusHistory,
  createMessage,
  getMessageById,
  listMessages,
  markMessagesSeen,
  markMessagesRead,
  createAttachment,
  getStats,
};
