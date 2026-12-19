import { Inject, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import type { CookieOptions, Request, Response } from "express";
import { ENV } from "../config/config.module";
import type { Env } from "../config/env";
import { WORKOS, type WorkosConfig } from "./workos.provider";

export const SESSION_COOKIE = "fr_session";
export const ORG_COOKIE = "fr_org";
export const STATE_COOKIE = "fr_auth_state";

/** WorkOS sessions outlive the access token; the cookie lasts as long as the refresh token. */
const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export interface SessionIdentity {
  workosUserId: string;
  sessionId: string;
}

/**
 * The WorkOS sealed session lives in an encrypted, httpOnly cookie. Each request unseals it,
 * checks the access token and refreshes it when it has expired.
 */
@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(WORKOS) private readonly workos: WorkosConfig | null,
  ) {}

  get enabled() {
    return this.workos !== null;
  }

  requireWorkos(): WorkosConfig {
    if (!this.workos) throw new ServiceUnavailableException("Sign-in is not configured.");
    return this.workos;
  }

  cookieOptions(maxAge?: number): CookieOptions {
    return {
      httpOnly: true,
      secure: this.env.NODE_ENV === "production" || this.env.APP_URL.startsWith("https://"),
      sameSite: "lax",
      path: "/",
      ...(maxAge ? { maxAge } : {}),
    };
  }

  setSession(res: Response, sealedSession: string) {
    res.cookie(SESSION_COOKIE, sealedSession, this.cookieOptions(SESSION_MAX_AGE_MS));
  }

  setActiveOrganization(res: Response, organizationId: string) {
    res.cookie(ORG_COOKIE, organizationId, this.cookieOptions(SESSION_MAX_AGE_MS));
  }

  clear(res: Response) {
    const opts = this.cookieOptions();
    res.clearCookie(SESSION_COOKIE, opts);
    res.clearCookie(ORG_COOKIE, opts);
  }

  /** Who is signed in, or null. Rotates the cookie when the access token was refreshed. */
  async resolve(req: Request, res: Response): Promise<SessionIdentity | null> {
    const sessionData = req.cookies?.[SESSION_COOKIE] as string | undefined;
    if (!sessionData || !this.workos) return null;
    const { client, cookiePassword } = this.workos;

    const session = client.userManagement.loadSealedSession({ sessionData, cookiePassword });
    const auth = await session.authenticate();
    if (auth.authenticated) return { workosUserId: auth.user.id, sessionId: auth.sessionId };
    if (auth.reason === "no_session_cookie_provided") return null;

    const refreshed = await session.refresh();
    if (refreshed.authenticated) {
      if (refreshed.sealedSession) this.setSession(res, refreshed.sealedSession);
      return { workosUserId: refreshed.user.id, sessionId: refreshed.sessionId };
    }
    if (refreshed.retryable) {
      this.logger.warn(`Session refresh failed, will retry: ${refreshed.reason}`);
      throw new ServiceUnavailableException("Sign-in is briefly unavailable. Try again.");
    }
    this.clear(res);
    return null;
  }

  async logoutUrl(req: Request): Promise<string> {
    const sessionData = req.cookies?.[SESSION_COOKIE] as string | undefined;
    if (!sessionData || !this.workos) return this.env.APP_URL;
    try {
      const session = this.workos.client.userManagement.loadSealedSession({
        sessionData,
        cookiePassword: this.workos.cookiePassword,
      });
      return await session.getLogoutUrl({ returnTo: this.env.APP_URL });
    } catch (err) {
      this.logger.warn(`Could not build a WorkOS logout URL: ${String(err)}`);
      return this.env.APP_URL;
    }
  }
}
