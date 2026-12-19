import {
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request, Response } from "express";
import type { DbHandle, User } from "@frontrunner/db";
import { roleAtLeast, type MemberRoleKey } from "@frontrunner/shared";
import { DB_HANDLE } from "../database/database.module";
import { MIN_ROLE_KEY, OPTIONAL_AUTH_KEY } from "./auth.decorators";
import type { AuthContext } from "./auth.types";
import { ProvisioningService } from "./provisioning.service";
import { ORG_COOKIE, SessionService } from "./session.service";

/** Header that picks the workspace for one request; otherwise the fr_org cookie decides. */
export const ORG_HEADER = "x-organization-id";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Resolves the signed-in user and their active workspace, then checks `@MinRole`. Every
 * tenant-scoped query must use `auth.organization.id` from here, never an id from the body.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    private readonly provisioning: ProvisioningService,
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const optional = this.reflector.getAllAndOverride<boolean>(OPTIONAL_AUTH_KEY, targets);
    const minRole = this.reflector.getAllAndOverride<MemberRoleKey>(MIN_ROLE_KEY, targets);
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    const identity = await this.sessions.resolve(req, res);
    if (!identity) {
      if (optional) return true;
      throw new UnauthorizedException();
    }

    const user = await this.loadUser(identity.workosUserId);
    req.auth = await this.resolveWorkspace(req, user);

    if (minRole && !roleAtLeast(req.auth.role, minRole)) {
      throw new ForbiddenException(`This needs the ${minRole} role or higher.`);
    }
    return true;
  }

  private async loadUser(workosUserId: string): Promise<User> {
    const user = await this.handle.prisma.user.findUnique({ where: { workosUserId } });
    if (user) return user;
    // Signed in at WorkOS but unknown here (say, the database was reset): provision now.
    const workos = this.sessions.requireWorkos();
    const profile = await workos.client.userManagement.getUser(workosUserId);
    const result = await this.provisioning.provision({
      workosUserId: profile.id,
      email: profile.email,
      emailVerified: profile.emailVerified,
      firstName: profile.firstName,
      lastName: profile.lastName,
      avatarUrl: profile.profilePictureUrl,
    });
    return result.user;
  }

  private async resolveWorkspace(req: Request, user: User): Promise<AuthContext> {
    const header = req.header(ORG_HEADER);
    const cookie = req.cookies?.[ORG_COOKIE] as string | undefined;
    const wanted = [header, cookie, user.lastOrganizationId].find(
      (id): id is string => typeof id === "string" && UUID.test(id),
    );

    const prisma = this.handle.prisma;
    let membership = wanted
      ? await prisma.membership.findUnique({
          where: { organizationId_userId: { organizationId: wanted, userId: user.id } },
          include: { organization: true },
        })
      : null;
    if (!membership && header) {
      throw new ForbiddenException("You are not a member of that workspace.");
    }
    membership ??= await prisma.membership.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: "asc" },
      include: { organization: true },
    });
    if (!membership) {
      const organizationId = await this.provisioning.ensureWorkspace(user);
      membership = await prisma.membership.findUniqueOrThrow({
        where: { organizationId_userId: { organizationId, userId: user.id } },
        include: { organization: true },
      });
    }
    return { user, organization: membership.organization, role: membership.role };
  }
}
