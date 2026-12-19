import {
  Controller,
  Get,
  HttpCode,
  Inject,
  Logger,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { DbHandle } from "@frontrunner/db";
import { ENV } from "../config/config.module";
import type { Env } from "../config/env";
import { DB_HANDLE } from "../database/database.module";
import { RateLimit, RateLimitGuard } from "../common/rate-limit";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { Auth } from "./auth.decorators";
import { AuthGuard } from "./auth.guard";
import type { AuthContext } from "./auth.types";
import { ProvisioningService } from "./provisioning.service";
import { SessionService, STATE_COOKIE } from "./session.service";

/** Where to land after sign-in: a path on our own site, never another origin. */
export function safeReturnTo(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return "/explorer";
  }
  if (value.includes("\\") || /[\r\n]/.test(value)) return "/explorer";
  return value;
}

const loginQuerySchema = z.object({
  returnTo: z.string().max(500).optional(),
  /** "google" skips the AuthKit screen and goes straight to Google. */
  provider: z.enum(["authkit", "google"]).default("authkit"),
  screen: z.enum(["sign-in", "sign-up"]).optional(),
  email: z.string().email().max(320).optional(),
});
type LoginQuery = z.infer<typeof loginQuerySchema>;

const STATE_MAX_AGE_MS = 10 * 60 * 1000;

@Controller("v1/auth")
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    private readonly sessions: SessionService,
    private readonly provisioning: ProvisioningService,
  ) {}

  /** Starts sign-in or sign-up at WorkOS AuthKit (email, password, magic link, Google). */
  @Get("login")
  @UseGuards(RateLimitGuard)
  @RateLimit({ bucket: "auth", limit: 30, windowSeconds: 60, per: "ip" })
  login(@Query(new ZodValidationPipe(loginQuerySchema)) query: LoginQuery, @Res() res: Response) {
    const workos = this.sessions.requireWorkos();
    const state = randomBytes(24).toString("base64url");
    const returnTo = safeReturnTo(query.returnTo);
    res.cookie(
      STATE_COOKIE,
      JSON.stringify({ state, returnTo }),
      this.sessions.cookieOptions(STATE_MAX_AGE_MS),
    );
    const url = workos.client.userManagement.getAuthorizationUrl({
      provider: query.provider === "google" ? "GoogleOAuth" : "authkit",
      clientId: workos.clientId,
      redirectUri: workos.redirectUri,
      state,
      ...(query.screen ? { screenHint: query.screen } : {}),
      ...(query.email ? { loginHint: query.email } : {}),
    });
    res.redirect(302, url);
  }

  /** WorkOS redirects here with a one-time code after the user signs in. */
  @Get("callback")
  @UseGuards(RateLimitGuard)
  @RateLimit({ bucket: "auth", limit: 30, windowSeconds: 60, per: "ip" })
  async callback(@Req() req: Request, @Res() res: Response) {
    const workos = this.sessions.requireWorkos();
    const fail = (reason: string) => {
      res.clearCookie(STATE_COOKIE, this.sessions.cookieOptions());
      res.redirect(302, `${this.env.APP_URL}/login?error=${encodeURIComponent(reason)}`);
    };

    const code = typeof req.query.code === "string" ? req.query.code : null;
    const state = typeof req.query.state === "string" ? req.query.state : "";
    if (typeof req.query.error === "string") return fail(req.query.error);
    const saved = parseState(req.cookies?.[STATE_COOKIE]);
    if (!code || !saved || !sameString(saved.state, state)) return fail("invalid_state");

    try {
      const auth = await workos.client.userManagement.authenticateWithCode({
        code,
        clientId: workos.clientId,
        ipAddress: req.ip,
        userAgent: req.header("user-agent"),
        session: { sealSession: true, cookiePassword: workos.cookiePassword },
      });
      if (!auth.sealedSession) return fail("no_session");

      const result = await this.provisioning.provision({
        workosUserId: auth.user.id,
        email: auth.user.email,
        emailVerified: auth.user.emailVerified,
        firstName: auth.user.firstName,
        lastName: auth.user.lastName,
        avatarUrl: auth.user.profilePictureUrl,
      });
      res.clearCookie(STATE_COOKIE, this.sessions.cookieOptions());
      this.sessions.setSession(res, auth.sealedSession);
      this.sessions.setActiveOrganization(res, result.organizationId);
      const welcome = result.joined.length ? `joined=${result.joined[0]!.via}` : "";
      const target = safeReturnTo(saved.returnTo);
      const sep = target.includes("?") ? "&" : "?";
      res.redirect(302, `${this.env.APP_URL}${target}${welcome ? sep + welcome : ""}`);
    } catch (err) {
      this.logger.warn(`Sign-in failed: ${String(err)}`);
      fail("sign_in_failed");
    }
  }

  /** Clears our cookies and returns the WorkOS URL that ends the AuthKit session too. */
  @Post("logout")
  @HttpCode(200)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const logoutUrl = await this.sessions.logoutUrl(req);
    this.sessions.clear(res);
    return { logoutUrl };
  }

  /** Whether sign-in is set up, so the web app can hide the buttons when it isn't. */
  @Get("config")
  config() {
    return { enabled: this.sessions.enabled };
  }

  /** The signed-in user, the active workspace and every workspace they belong to. */
  @Get("me")
  @UseGuards(AuthGuard)
  async me(@Auth() auth: AuthContext) {
    const memberships = await this.handle.prisma.membership.findMany({
      where: { userId: auth.user.id },
      include: { organization: true },
      orderBy: { createdAt: "asc" },
    });
    return {
      user: {
        id: auth.user.id,
        email: auth.user.email,
        emailVerified: auth.user.emailVerified,
        name: auth.user.name,
        avatarUrl: auth.user.avatarUrl,
      },
      organization: {
        id: auth.organization.id,
        name: auth.organization.name,
        slug: auth.organization.slug,
        plan: auth.organization.plan,
      },
      role: auth.role,
      organizations: memberships.map((m) => ({
        id: m.organization.id,
        name: m.organization.name,
        slug: m.organization.slug,
        plan: m.organization.plan,
        role: m.role,
      })),
    };
  }
}

function parseState(raw: unknown): { state: string; returnTo: string } | null {
  if (typeof raw !== "string") return null;
  try {
    const parsed = JSON.parse(raw) as { state?: unknown; returnTo?: unknown };
    if (typeof parsed.state !== "string") return null;
    return { state: parsed.state, returnTo: safeReturnTo(parsed.returnTo) };
  } catch {
    return null;
  }
}

function sameString(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
