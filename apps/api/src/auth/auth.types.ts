import type { Organization, User } from "@frontrunner/db";
import type { MemberRoleKey } from "@frontrunner/shared";

/** Who is calling and in which workspace. Set on the request by AuthGuard. */
export interface AuthContext {
  user: User;
  organization: Organization;
  role: MemberRoleKey;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}
