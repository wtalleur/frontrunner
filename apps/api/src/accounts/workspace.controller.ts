import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { z } from "zod";
import { MEMBER_ROLES, type MemberRoleKey } from "@frontrunner/shared";
import { Auth, MinRole } from "../auth/auth.decorators";
import { AuthGuard } from "../auth/auth.guard";
import type { AuthContext } from "../auth/auth.types";
import { SessionService } from "../auth/session.service";
import { BillingService } from "../billing/billing.service";
import { RateLimit, RateLimitGuard } from "../common/rate-limit";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { WorkspaceService } from "./workspace.service";

const nameSchema = z.object({ name: z.string().trim().min(1).max(80) });
const roleSchema = z.object({ role: z.enum(MEMBER_ROLES) });
const inviteSchema = z.object({
  email: z.string().trim().email().max(320),
  role: z.enum(MEMBER_ROLES).default("member"),
});
const domainSchema = z.object({
  domain: z.string().trim().min(3).max(253),
  autoJoin: z.boolean().default(true),
  role: z.enum(["member", "admin"]).default("member"),
});
const domainPatchSchema = z.object({
  autoJoin: z.boolean().optional(),
  role: z.enum(["member", "admin"]).optional(),
});

/** Workspaces the caller belongs to: create one, switch between them. */
@Controller("v1/workspaces")
@UseGuards(AuthGuard)
export class WorkspacesController {
  constructor(
    private readonly workspaces: WorkspaceService,
    private readonly sessions: SessionService,
  ) {}

  /** Rate-limited: each new workspace starts with Free credits. */
  @Post()
  @UseGuards(RateLimitGuard)
  @RateLimit({ bucket: "workspace-create", limit: 5, windowSeconds: 3600 })
  async create(
    @Auth() auth: AuthContext,
    @Body(new ZodValidationPipe(nameSchema)) body: { name: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const org = await this.workspaces.create(auth.user, body.name);
    this.sessions.setActiveOrganization(res, org.id);
    return { id: org.id, name: org.name, slug: org.slug, plan: org.plan };
  }

  @Post(":id/switch")
  @HttpCode(200)
  async switch(
    @Auth() auth: AuthContext,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.workspaces.switchTo(auth.user, id);
    this.sessions.setActiveOrganization(res, id);
    return result;
  }
}

/** The active workspace (picked by the fr_org cookie or the x-organization-id header). */
@Controller("v1/workspace")
@UseGuards(AuthGuard)
export class WorkspaceController {
  constructor(
    private readonly workspaces: WorkspaceService,
    private readonly billing: BillingService,
  ) {}

  @Get()
  async get(@Auth() auth: AuthContext) {
    const org = auth.organization;
    return {
      id: org.id,
      name: org.name,
      slug: org.slug,
      plan: org.plan,
      role: auth.role,
      seatsUsed: await this.billing.seatsUsed(org.id),
    };
  }

  @Patch()
  @MinRole("admin")
  rename(
    @Auth() auth: AuthContext,
    @Body(new ZodValidationPipe(nameSchema)) body: { name: string },
  ) {
    return this.workspaces.rename(auth, body.name);
  }

  @Get("members")
  members(@Auth() auth: AuthContext) {
    return this.workspaces.members(auth);
  }

  @Patch("members/:userId")
  @MinRole("admin")
  changeRole(
    @Auth() auth: AuthContext,
    @Param("userId", new ParseUUIDPipe()) userId: string,
    @Body(new ZodValidationPipe(roleSchema)) body: { role: MemberRoleKey },
  ) {
    return this.workspaces.changeRole(auth, userId, body.role);
  }

  /** Admins remove others; anyone can remove themselves (leave). */
  @Delete("members/:userId")
  removeMember(@Auth() auth: AuthContext, @Param("userId", new ParseUUIDPipe()) userId: string) {
    return this.workspaces.removeMember(auth, userId);
  }

  @Get("invitations")
  @MinRole("admin")
  invitations(@Auth() auth: AuthContext) {
    return this.workspaces.invitations(auth);
  }

  /** Rate-limited: each invitation sends an email through WorkOS. */
  @Post("invitations")
  @MinRole("admin")
  @UseGuards(RateLimitGuard)
  @RateLimit({ bucket: "invite", limit: 30, windowSeconds: 3600 })
  invite(
    @Auth() auth: AuthContext,
    @Body(new ZodValidationPipe(inviteSchema)) body: { email: string; role: MemberRoleKey },
  ) {
    return this.workspaces.invite(auth, body.email, body.role);
  }

  @Delete("invitations/:id")
  @MinRole("admin")
  revoke(@Auth() auth: AuthContext, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.workspaces.revokeInvitation(auth, id);
  }

  @Get("domains")
  @MinRole("admin")
  domains(@Auth() auth: AuthContext) {
    return this.workspaces.domains(auth);
  }

  @Post("domains")
  @MinRole("admin")
  addDomain(
    @Auth() auth: AuthContext,
    @Body(new ZodValidationPipe(domainSchema))
    body: { domain: string; autoJoin: boolean; role: "member" | "admin" },
  ) {
    return this.workspaces.addDomain(auth, body.domain, body.autoJoin, body.role);
  }

  @Patch("domains/:id")
  @MinRole("admin")
  updateDomain(
    @Auth() auth: AuthContext,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(domainPatchSchema))
    body: { autoJoin?: boolean; role?: "member" | "admin" },
  ) {
    return this.workspaces.updateDomain(auth, id, body);
  }

  @Delete("domains/:id")
  @MinRole("admin")
  removeDomain(@Auth() auth: AuthContext, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.workspaces.removeDomain(auth, id);
  }
}
