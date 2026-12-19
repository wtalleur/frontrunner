import { Prisma } from "./generated/prisma/client";

/**
 * Row-locks a workspace until the transaction ends. Take it before reading counts you are
 * about to enforce (seats, owners), so concurrent requests check one at a time.
 */
export async function lockOrganization(tx: Prisma.TransactionClient, organizationId: string) {
  await tx.$queryRaw(
    Prisma.sql`SELECT 1 FROM organizations WHERE id = ${organizationId}::uuid FOR UPDATE`,
  );
}
