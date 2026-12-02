const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "..", ".env") });

const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required to connect Prisma to PostgreSQL");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

module.exports = { prisma };
