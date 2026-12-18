import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";

export type Database = PrismaClient;

export interface DbHandle {
  prisma: PrismaClient;
  close: () => Promise<void>;
}

export interface DbOptions {
  /** Max connections in the pg pool. */
  max?: number;
}

export function createDb(connectionString: string, options: DbOptions = {}): DbHandle {
  const adapter = new PrismaPg({ connectionString, max: options.max ?? 10 });
  const prisma = new PrismaClient({ adapter });
  return { prisma, close: () => prisma.$disconnect() };
}
