const DEFAULT_WELCOME_MESSAGE =
  "👋 Hello!\n\nWelcome to TownNeed.\nNeed help booking a service?\n\nType your message below and we'll continue the conversation on WhatsApp.";

const DEFAULT_MESSAGE_TEMPLATE = "Hi TownNeed,\nI want to book {{service_name}} service.";

const DEFAULT_QUICK_BUTTONS = [
  { emoji: "💧", label: "Water Utility", serviceName: "Water Utility", customMessage: null },
  { emoji: "🔧", label: "Plumbing", serviceName: "Plumbing", customMessage: null },
  { emoji: "⚡", label: "Electrical", serviceName: "Electrical", customMessage: null },
  { emoji: "❄", label: "AC Repair", serviceName: "AC Repair", customMessage: null },
  { emoji: "🔌", label: "Appliance Repair", serviceName: "Appliance Repair", customMessage: null },
  { emoji: "🎉", label: "Event Service", serviceName: "Event Service", customMessage: null },
  { emoji: "📞", label: "Call Me Back", serviceName: null, customMessage: "Hi TownNeed, please call me back regarding my query." },
  { emoji: "💬", label: "Other Query", serviceName: null, customMessage: "Hi TownNeed, I have a query." },
];

let seeded;

function ensureSeeded(prisma) {
  if (!seeded) {
    seeded = (async () => {
      await prisma.whatsappSettings.upsert({
        where: { id: 1 },
        update: {},
        create: {
          id: 1,
          welcomeMessage: DEFAULT_WELCOME_MESSAGE,
          messageTemplate: DEFAULT_MESSAGE_TEMPLATE,
        },
      });

      const count = await prisma.whatsappQuickButton.count();
      if (count === 0) {
        await prisma.whatsappQuickButton.createMany({
          data: DEFAULT_QUICK_BUTTONS.map((button, index) => ({
            emoji: button.emoji,
            label: button.label,
            serviceName: button.serviceName,
            customMessage: button.customMessage,
            sortOrder: index,
          })),
        });
      }
    })();
  }
  return seeded;
}

function toSettings(row) {
  return {
    enabled: row.enabled,
    whatsappNumber: row.whatsappNumber,
    headerTitle: row.headerTitle,
    headerSubtitle: row.headerSubtitle,
    welcomeMessage: row.welcomeMessage,
    messageTemplate: row.messageTemplate,
    position: row.position,
    bottomOffset: row.bottomOffset,
    sideOffset: row.sideOffset,
    updatedAt: row.updatedAt,
  };
}

function toButton(row) {
  return {
    id: row.id,
    emoji: row.emoji,
    label: row.label,
    serviceName: row.serviceName,
    customMessage: row.customMessage,
    sortOrder: row.sortOrder,
  };
}

async function listQuickButtons(prisma) {
  await ensureSeeded(prisma);
  const rows = await prisma.whatsappQuickButton.findMany({ orderBy: { sortOrder: "asc" } });
  return rows.map(toButton);
}

async function getSettings(prisma) {
  await ensureSeeded(prisma);
  const row = await prisma.whatsappSettings.findUnique({ where: { id: 1 } });
  return { ...toSettings(row), quickButtons: await listQuickButtons(prisma) };
}

async function updateSettings(prisma, patch) {
  await ensureSeeded(prisma);
  const current = toSettings(await prisma.whatsappSettings.findUnique({ where: { id: 1 } }));

  const next = {
    enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : current.enabled,
    whatsappNumber: patch.whatsappNumber !== undefined ? patch.whatsappNumber : current.whatsappNumber,
    headerTitle: patch.headerTitle !== undefined ? patch.headerTitle : current.headerTitle,
    headerSubtitle: patch.headerSubtitle !== undefined ? patch.headerSubtitle : current.headerSubtitle,
    welcomeMessage: patch.welcomeMessage !== undefined ? patch.welcomeMessage : current.welcomeMessage,
    messageTemplate: patch.messageTemplate !== undefined ? patch.messageTemplate : current.messageTemplate,
    position: patch.position !== undefined ? patch.position : current.position,
    bottomOffset: patch.bottomOffset !== undefined ? patch.bottomOffset : current.bottomOffset,
    sideOffset: patch.sideOffset !== undefined ? patch.sideOffset : current.sideOffset,
  };

  await prisma.whatsappSettings.update({ where: { id: 1 }, data: next });

  return getSettings(prisma);
}

async function createQuickButton(prisma, payload) {
  await ensureSeeded(prisma);
  const aggregate = await prisma.whatsappQuickButton.aggregate({ _max: { sortOrder: true } });
  const maxOrder = aggregate._max.sortOrder;

  const button = await prisma.whatsappQuickButton.create({
    data: {
      emoji: payload.emoji || "",
      label: payload.label,
      serviceName: payload.serviceName || null,
      customMessage: payload.customMessage || null,
      sortOrder: (maxOrder ?? -1) + 1,
    },
  });

  return toButton(button);
}

async function updateQuickButton(prisma, id, patch) {
  await ensureSeeded(prisma);
  const current = await prisma.whatsappQuickButton.findUnique({ where: { id } });
  if (!current) return null;

  const next = {
    emoji: patch.emoji !== undefined ? patch.emoji : current.emoji,
    label: patch.label !== undefined ? patch.label : current.label,
    serviceName: patch.serviceName !== undefined ? patch.serviceName : current.serviceName,
    customMessage: patch.customMessage !== undefined ? patch.customMessage : current.customMessage,
  };

  const updated = await prisma.whatsappQuickButton.update({ where: { id }, data: next });
  return toButton(updated);
}

async function deleteQuickButton(prisma, id) {
  await ensureSeeded(prisma);
  await prisma.whatsappQuickButton.deleteMany({ where: { id } });
}

async function reorderQuickButtons(prisma, orderedIds) {
  await ensureSeeded(prisma);
  await prisma.$transaction(orderedIds.map((id, index) => prisma.whatsappQuickButton.update({ where: { id }, data: { sortOrder: index } })));
  return listQuickButtons(prisma);
}

module.exports = {
  getSettings,
  updateSettings,
  listQuickButtons,
  createQuickButton,
  updateQuickButton,
  deleteQuickButton,
  reorderQuickButtons,
};
