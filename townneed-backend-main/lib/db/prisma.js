const { PrismaClient } = require("@prisma/client");

const prisma = globalThis.__townneedPrisma || new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalThis.__townneedPrisma = prisma;
}

module.exports = prisma;
