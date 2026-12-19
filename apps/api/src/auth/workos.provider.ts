import type { Provider } from "@nestjs/common";
import { WorkOS } from "@workos-inc/node";
import { ENV } from "../config/config.module";
import type { Env } from "../config/env";

export const WORKOS = Symbol("WORKOS");

export interface WorkosConfig {
  client: WorkOS;
  clientId: string;
  cookiePassword: string;
  redirectUri: string;
}

/** Null until WORKOS_API_KEY, WORKOS_CLIENT_ID and WORKOS_COOKIE_PASSWORD are all set. */
export const workosProvider: Provider = {
  provide: WORKOS,
  inject: [ENV],
  useFactory: (env: Env): WorkosConfig | null => {
    if (!env.WORKOS_API_KEY || !env.WORKOS_CLIENT_ID || !env.WORKOS_COOKIE_PASSWORD) return null;
    return {
      client: new WorkOS(env.WORKOS_API_KEY, { clientId: env.WORKOS_CLIENT_ID }),
      clientId: env.WORKOS_CLIENT_ID,
      cookiePassword: env.WORKOS_COOKIE_PASSWORD,
      redirectUri: env.WORKOS_REDIRECT_URI ?? `${env.APP_URL}/api/v1/auth/callback`,
    };
  },
};
