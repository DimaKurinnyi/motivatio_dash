import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "@/generated/prisma/client";

// Dev keeps one client across hot reloads. It is tied to the schema it was generated from: after
// `prisma generate` with new models or fields (e.g. after pulling a migration) a client kept from
// before would lack them, so a changed fingerprint makes a new one.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; prismaSchema?: string };

const schema = JSON.stringify(
  Object.entries(Prisma)
    .filter(([name]) => name === "ModelName" || name.endsWith("ScalarFieldEnum"))
    .sort(([a], [b]) => a.localeCompare(b)),
);

function createClient() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  return new PrismaClient({ adapter });
}

const cached = globalForPrisma.prismaSchema === schema ? globalForPrisma.prisma : undefined;
if (globalForPrisma.prisma && !cached) void globalForPrisma.prisma.$disconnect();

export const db = cached ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
  globalForPrisma.prismaSchema = schema;
}
