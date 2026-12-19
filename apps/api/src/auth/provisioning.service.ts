import { ConflictException, Inject, Injectable, Logger } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { lockOrganization, type DbHandle, type Prisma, type User } from "@frontrunner/db";
import {
  emailDomain,
  hasSeatCapacity,
  higherRole,
  isPublicEmailDomain,
  normalizeEmail,
  slugify,
} from "@frontrunner/shared";
import { DB_HANDLE } from "../database/database.module";

/** What we know about a person from WorkOS after they sign in. */
export interface IdentityProfile {
  workosUserId: string;
  email: string;
  emailVerified: boolean;
  firstName?: string | null;
  lastName?: string | null;
  avatarUrl?: string | null;
}

export interface ProvisionResult {
  user: User;
  /** The workspace to open after sign-in. */
  organizationId: string;
  /** Workspaces joined during this sign-in, from invitations or domain auto-join. */
  joined: Array<{ organizationId: string; via: "invitation" | "domain" }>;
  createdWorkspace: boolean;
}

/**
 * Runs at every sign-in. Links the WorkOS identity to a user row, accepts pending invitations
 * for the user's verified email, auto-joins the workspace that claimed the email's domain and,
 * if the user still has no workspace, creates a personal one with them as owner.
 */
@Injectable()
export class ProvisioningService {
  private readonly logger = new Logger(ProvisioningService.name);

  constructor(@Inject(DB_HANDLE) private readonly handle: DbHandle) {}

  async provision(profile: IdentityProfile): Promise<ProvisionResult> {
    return this.handle.prisma.$transaction((tx) => this.provisionTx(tx, profile));
  }

  /** For a signed-in user who has left every workspace. */
  async ensureWorkspace(user: User): Promise<string> {
    return this.handle.prisma.$transaction(async (tx) => {
      const existing = await tx.membership.findFirst({
        where: { userId: user.id },
        orderBy: { createdAt: "asc" },
      });
      return existing?.organizationId ?? (await this.createPersonalWorkspace(tx, user)).id;
    });
  }

  private async provisionTx(
    tx: Prisma.TransactionClient,
    profile: IdentityProfile,
  ): Promise<ProvisionResult> {
    const email = normalizeEmail(profile.email);
    const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ") || null;
    const now = new Date();

    let user = await tx.user.findUnique({ where: { workosUserId: profile.workosUserId } });
    if (!user) {
      const byEmail = await tx.user.findUnique({ where: { email } });
      if (byEmail) {
        // Someone (an invite, an import) created this user before they signed in. Only link a
        // verified address, or anyone could take over a row by typing its email into sign-up.
        // WorkOS keeps emails unique, so a verified match with another WorkOS id means the old
        // WorkOS user was deleted and this is the same person signing up again.
        if (!profile.emailVerified) {
          throw new ConflictException(
            "An account with this email already exists. Verify your email address and try again.",
          );
        }
        user = byEmail;
      }
    }

    const data = {
      workosUserId: profile.workosUserId,
      email,
      emailVerified: profile.emailVerified,
      name: name ?? user?.name ?? null,
      avatarUrl: profile.avatarUrl ?? null,
      lastSignInAt: now,
    };
    user = user
      ? await tx.user.update({ where: { id: user.id }, data })
      : await tx.user.create({ data });

    const joined: ProvisionResult["joined"] = [];
    if (profile.emailVerified) {
      joined.push(...(await this.acceptInvitations(tx, user, now)));
      const viaDomain = await this.joinByDomain(tx, user);
      if (viaDomain) joined.push({ organizationId: viaDomain, via: "domain" });
    }

    const lastOrg = user.lastOrganizationId;
    const memberships = await tx.membership.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "asc" },
    });
    let createdWorkspace = false;
    let organizationId: string;
    if (joined.length) {
      organizationId = joined[0]!.organizationId;
    } else if (lastOrg && memberships.some((m) => m.organizationId === lastOrg)) {
      organizationId = lastOrg;
    } else if (memberships.length) {
      organizationId = memberships[0]!.organizationId;
    } else {
      organizationId = (await this.createPersonalWorkspace(tx, user)).id;
      createdWorkspace = true;
    }

    user = await tx.user.update({
      where: { id: user.id },
      data: { lastOrganizationId: organizationId },
    });
    return { user, organizationId, joined, createdWorkspace };
  }

  private async acceptInvitations(tx: Prisma.TransactionClient, user: User, now: Date) {
    const invitations = await tx.invitation.findMany({
      where: { email: user.email, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: "asc" },
    });
    const joined: ProvisionResult["joined"] = [];
    for (const invite of invitations) {
      const key = { organizationId: invite.organizationId, userId: user.id };
      const existing = await tx.membership.findUnique({ where: { organizationId_userId: key } });
      if (existing) {
        const role = higherRole(existing.role, invite.role);
        if (role !== existing.role) {
          await tx.membership.update({ where: { organizationId_userId: key }, data: { role } });
        }
      } else {
        await tx.membership.create({ data: { ...key, role: invite.role } });
        // An explicit invitation overrides an earlier removal.
        await tx.membershipRemoval.deleteMany({ where: key });
        joined.push({ organizationId: invite.organizationId, via: "invitation" });
      }
      await tx.invitation.update({ where: { id: invite.id }, data: { acceptedAt: now } });
    }
    return joined;
  }

  /** Joins the workspace that claimed this email's domain, if it has a free seat. */
  private async joinByDomain(tx: Prisma.TransactionClient, user: User): Promise<string | null> {
    const domain = emailDomain(user.email);
    if (!domain || isPublicEmailDomain(domain)) return null;
    const claim = await tx.organizationDomain.findUnique({
      where: { domain },
      include: { organization: true },
    });
    if (!claim?.autoJoin) return null;

    const key = { organizationId: claim.organizationId, userId: user.id };
    if (await tx.membership.findUnique({ where: { organizationId_userId: key } })) return null;
    // Someone who left or was removed only comes back through a new invitation.
    if (await tx.membershipRemoval.findUnique({ where: { organizationId_userId: key } })) {
      return null;
    }
    // Same seat lock as invitations, so simultaneous sign-ins can't overfill the plan.
    await lockOrganization(tx, claim.organizationId);

    const [members, pending] = await Promise.all([
      tx.membership.count({ where: { organizationId: claim.organizationId } }),
      tx.invitation.count({
        where: {
          organizationId: claim.organizationId,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
      }),
    ]);
    if (!hasSeatCapacity(claim.organization.plan, members + pending)) {
      this.logger.log(
        `Skipped domain auto-join of ${user.id} to ${claim.organizationId}: no free seats`,
      );
      return null;
    }
    await tx.membership.create({ data: { ...key, role: claim.role } });
    return claim.organizationId;
  }

  private async createPersonalWorkspace(tx: Prisma.TransactionClient, user: User) {
    const first = user.name?.split(" ")[0] ?? user.email.split("@")[0]!;
    const name = `${first}'s workspace`;
    return tx.organization.create({
      data: {
        name,
        slug: `${slugify(first)}-${randomBytes(3).toString("hex")}`,
        memberships: { create: { userId: user.id, role: "owner" } },
      },
    });
  }
}
