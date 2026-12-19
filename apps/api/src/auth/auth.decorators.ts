import {
  createParamDecorator,
  SetMetadata,
  UnauthorizedException,
  type ExecutionContext,
} from "@nestjs/common";
import type { Request } from "express";
import type { MemberRoleKey } from "@frontrunner/shared";
import type { AuthContext } from "./auth.types";

export const MIN_ROLE_KEY = "auth:minRole";
export const OPTIONAL_AUTH_KEY = "auth:optional";

/** Require at least this workspace role (owner > admin > member). */
export const MinRole = (role: MemberRoleKey) => SetMetadata(MIN_ROLE_KEY, role);

/** Let signed-out callers through; `@Auth()` is then undefined for them. */
export const OptionalAuth = () => SetMetadata(OPTIONAL_AUTH_KEY, true);

/** The caller's AuthContext. Throws when the route allowed signed-out callers and there's none. */
export const Auth = createParamDecorator((optional: boolean | undefined, ctx: ExecutionContext) => {
  const auth = ctx.switchToHttp().getRequest<Request>().auth;
  if (!auth && !optional) throw new UnauthorizedException();
  return auth as AuthContext;
});
