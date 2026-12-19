import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { lockOrganization, type DbHandle, type MemberRole, type User } from "@frontrunner/db";
import {
  canInviteAs,
  DOMAIN_PATTERN,
  emailDomain,
  hasSeatCapacity,
  isPublicEmailDomain,
  normalizeEmail,
  removalError,
  roleChangeError,
  slugify,
  type MemberRoleKey,
} from "@frontrunner/shared";
import type { AuthContext } from "../auth/auth.types";
import { WORKOS, type WorkosConfig } from "../auth/workos.provider";
import { ENV } from "../config/config.module";
import type { Env } from "../config/env";
import { DB_HANDLE } from "../database/database.module";

const INVITE_DAYS = 7;

/** 402: the plan has no free seat. The web app shows an upgrade prompt. */
export class SeatLimitException extends HttpException {
  constructor() {
    super("Your plan has no free seats. Upgrade to add more people.", HttpStatus.PAYMENT_REQUIRED);
  }
}

/** Members, invitations and claimed domains of the caller's active workspace. */
@Injectable()
export class WorkspaceService {
  private readonly logger = new Logger(WorkspaceService.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(WORKOS) private readonly workos: WorkosConfig | null,
  ) {}

  private get prisma() {
    return this.handle.prisma;
  }

  // -- Workspaces ----------------------------------------------------------------------------

  async create(user: User, name: string) {
    const org = await this.prisma.organization.create({
      data: {
        name,
        slug: `${slugify(name)}-${randomBytes(3).toString("hex")}`,
        memberships: { create: { userId: user.id, role: "owner" } },
      },
    });
    await this.prisma.user.update({ where: { id: user.id }, data: { lastOrganizationId: org.id } });
    return org;
  }

  async rename(auth: AuthContext, name: string) {
    return this.prisma.organization.update({ where: { id: auth.organization.id }, data: { name } });
  }

  /** Checks membership, then makes the workspace the user's default. */
  async switchTo(user: User, organizationId: string) {
    const membership = await this.prisma.membership.findUnique({
      where: { organizationId_userId: { organizationId, userId: user.id } },
    });
    if (!membership) throw new NotFoundException("Workspace not found.");
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastOrganizationId: organizationId },
    });
    return { organizationId };
  }

  // -- Members -------------------------------------------------------------------------------

  async members(auth: AuthContext) {
    const rows = await this.prisma.membership.findMany({
      where: { organizationId: auth.organization.id },
      include: { user: true },
      orderBy: { createdAt: "asc" },
    });
    return rows.map((m) => ({
      userId: m.userId,
      email: m.user.email,
      name: m.user.name,
      avatarUrl: m.user.avatarUrl,
      role: m.role,
      joinedAt: m.createdAt,
    }));
  }

  async changeRole(auth: AuthContext, userId: string, newRole: MemberRoleKey) {
    const organizationId = auth.organization.id;
    await this.prisma.$transaction(async (tx) => {
      // Serializes role changes and removals per workspace, so two owners demoting each other
      // at once can't leave it with none.
      await lockOrganization(tx, organizationId);
      const target = await tx.membership.findUnique({
        where: { organizationId_userId: { organizationId, userId } },
      });
      if (!target) throw new NotFoundException("Member not found.");
      const ownerCount = await tx.membership.count({ where: { organizationId, role: "owner" } });
      const error = roleChangeError({
        actorRole: auth.role,
        targetRole: target.role,
        newRole,
        ownerCount,
      });
      if (error) throw new ForbiddenException(error);
      await tx.membership.update({
        where: { organizationId_userId: { organizationId, userId } },
        data: { role: newRole },
      });
    });
    return { userId, role: newRole };
  }

  async removeMember(auth: AuthContext, userId: string) {
    const organizationId = auth.organization.id;
    await this.prisma.$transaction(async (tx) => {
      // Serializes role changes and removals per workspace, so two owners demoting each other
      // at once can't leave it with none.
      await lockOrganization(tx, organizationId);
      const target = await tx.membership.findUnique({
        where: { organizationId_userId: { organizationId, userId } },
      });
      if (!target) throw new NotFoundException("Member not found.");
      const ownerCount = await tx.membership.count({ where: { organizationId, role: "owner" } });
      const error = removalError({
        actorRole: auth.role,
        targetRole: target.role,
        ownerCount,
        self: userId === auth.user.id,
      });
      if (error) throw new ForbiddenException(error);
      await tx.membership.delete({ where: { organizationId_userId: { organizationId, userId } } });
      // Remember the removal so domain auto-join doesn't add them back at their next sign-in.
      await tx.membershipRemoval.upsert({
        where: { organizationId_userId: { organizationId, userId } },
        create: { organizationId, userId },
        update: { removedAt: new Date() },
      });
    });
    return { removed: userId };
  }

  // -- Invitations ---------------------------------------------------------------------------

  async invitations(auth: AuthContext) {
    return this.prisma.invitation.findMany({
      where: {
        organizationId: auth.organization.id,
        acceptedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    });
  }

  async invite(auth: AuthContext, rawEmail: string, role: MemberRoleKey) {
    if (!canInviteAs(auth.role, role)) {
      throw new ForbiddenException("Only an owner can invite someone as an owner.");
    }
    const email = normalizeEmail(rawEmail);
    const organizationId = auth.organization.id;
    const now = new Date();

    const invitation = await this.prisma.$transaction(async (tx) => {
      // Concurrent invitations must not both take the last free seat.
      await lockOrganization(tx, organizationId);
      const existingMember = await tx.membership.findFirst({
        where: { organizationId, user: { email } },
      });
      if (existingMember) throw new ConflictException(`${email} is already a member.`);

      // A new invitation replaces any open one for the same address.
      await tx.invitation.updateMany({
        where: { organizationId, email, acceptedAt: null, revokedAt: null },
        data: { revokedAt: now },
      });
      const [members, pending] = await Promise.all([
        tx.membership.count({ where: { organizationId } }),
        tx.invitation.count({
          where: { organizationId, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
        }),
      ]);
      if (!hasSeatCapacity(auth.organization.plan, members + pending)) {
        throw new SeatLimitException();
      }
      return tx.invitation.create({
        data: {
          organizationId,
          email,
          role: role as MemberRole,
          invitedById: auth.user.id,
          expiresAt: new Date(now.getTime() + INVITE_DAYS * 24 * 60 * 60 * 1000),
        },
      });
    });

    const emailSent = await this.sendInviteEmail(invitation.id, email, auth.user);
    return {
      id: invitation.id,
      email,
      role: invitation.role,
      expiresAt: invitation.expiresAt,
      emailSent,
      /** Share this when the email couldn't be sent. Signing up with the address accepts it. */
      signUpUrl: `${this.env.APP_URL}/login?mode=sign-up&email=${encodeURIComponent(email)}`,
    };
  }

  async revokeInvitation(auth: AuthContext, id: string) {
    const invitation = await this.prisma.invitation.findFirst({
      where: { id, organizationId: auth.organization.id, acceptedAt: null, revokedAt: null },
    });
    if (!invitation) throw new NotFoundException("Invitation not found.");
    await this.prisma.invitation.update({ where: { id }, data: { revokedAt: new Date() } });
    if (invitation.workosInvitationId && this.workos) {
      await this.workos.client.userManagement
        .revokeInvitation(invitation.workosInvitationId)
        .catch((err: unknown) => this.logger.warn(`WorkOS revoke failed: ${String(err)}`));
    }
    return { revoked: id };
  }

  /**
   * WorkOS emails the invitee a sign-up link. Our invitation row is what grants access (it's
   * matched by verified email at sign-in), so a failed email is reported, not fatal.
   */
  private async sendInviteEmail(invitationId: string, email: string, inviter: User) {
    if (!this.workos) return false;
    try {
      const sent = await this.workos.client.userManagement.sendInvitation({
        email,
        expiresInDays: INVITE_DAYS,
        ...(inviter.workosUserId ? { inviterUserId: inviter.workosUserId } : {}),
      });
      await this.prisma.invitation.update({
        where: { id: invitationId },
        data: { workosInvitationId: sent.id },
      });
      return true;
    } catch (err) {
      this.logger.warn(`WorkOS invitation email to ${email} failed: ${String(err)}`);
      return false;
    }
  }

  // -- Domains -------------------------------------------------------------------------------

  async domains(auth: AuthContext) {
    return this.prisma.organizationDomain.findMany({
      where: { organizationId: auth.organization.id },
      select: { id: true, domain: true, autoJoin: true, role: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    });
  }

  /**
   * Claim an email domain for auto-join. The claimer proves control by signing in with a
   * verified address at that domain. Consumer domains like gmail.com can't be claimed.
   */
  async addDomain(auth: AuthContext, rawDomain: string, autoJoin: boolean, role: MemberRoleKey) {
    const domain = rawDomain.trim().toLowerCase();
    if (!DOMAIN_PATTERN.test(domain))
      throw new BadRequestException("Enter a domain like acme.com.");
    if (isPublicEmailDomain(domain)) {
      throw new BadRequestException(`${domain} is a public email provider and can't be claimed.`);
    }
    if (role === "owner") throw new BadRequestException("Auto-join can grant member or admin.");
    if (!auth.user.emailVerified || emailDomain(auth.user.email) !== domain) {
      throw new ForbiddenException(
        `To claim ${domain}, sign in with a verified email address at ${domain}.`,
      );
    }
    const existing = await this.prisma.organizationDomain.findUnique({ where: { domain } });
    if (existing) {
      throw new ConflictException(
        existing.organizationId === auth.organization.id
          ? `${domain} is already claimed by this workspace.`
          : `${domain} is claimed by another workspace.`,
      );
    }
    return this.prisma.organizationDomain.create({
      data: { organizationId: auth.organization.id, domain, autoJoin, role: role as MemberRole },
      select: { id: true, domain: true, autoJoin: true, role: true, createdAt: true },
    });
  }

  async updateDomain(
    auth: AuthContext,
    id: string,
    patch: { autoJoin?: boolean; role?: MemberRoleKey },
  ) {
    if (patch.role === "owner")
      throw new BadRequestException("Auto-join can grant member or admin.");
    const found = await this.prisma.organizationDomain.findFirst({
      where: { id, organizationId: auth.organization.id },
    });
    if (!found) throw new NotFoundException("Domain not found.");
    return this.prisma.organizationDomain.update({
      where: { id },
      data: {
        ...(patch.autoJoin === undefined ? {} : { autoJoin: patch.autoJoin }),
        ...(patch.role ? { role: patch.role as MemberRole } : {}),
      },
      select: { id: true, domain: true, autoJoin: true, role: true, createdAt: true },
    });
  }

  async removeDomain(auth: AuthContext, id: string) {
    const { count } = await this.prisma.organizationDomain.deleteMany({
      where: { id, organizationId: auth.organization.id },
    });
    if (!count) throw new NotFoundException("Domain not found.");
    return { removed: id };
  }
}
