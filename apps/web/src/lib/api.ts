import type {
  BidRequestList,
  MemberRoleKey,
  SelfServePlanKey,
  PlanDefinition,
  PlanKey,
  PlayArea,
  PlayTemplate,
  ScoreReason,
  SourceDefinition,
} from "@frontrunner/shared";

export interface Household {
  parcelId: string;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  owner: string | null;
  yearBuilt: number | null;
  location: { lat: number; lng: number };
  score: number;
  reasons: ScoreReason[];
}

export interface PlayRunResult {
  total: number;
  truncated: boolean;
  households: Household[];
}

export interface SourceStatus extends SourceDefinition {
  enabled: boolean;
  lastSyncAt: string | null;
  lastStatus: "running" | "succeeded" | "failed" | null;
  lastRowCount: number | null;
  lastError: string | null;
}

export interface EventFeatureCollection {
  type: "FeatureCollection";
  features: Array<{
    type: "Feature";
    id: string;
    geometry: unknown;
    properties: { signal: string; severity: number; headline: string | null; occurredAt: string };
  }>;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  plan: PlanKey;
}

export interface Me {
  user: {
    id: string;
    email: string;
    emailVerified: boolean;
    name: string | null;
    avatarUrl: string | null;
  };
  organization: WorkspaceSummary;
  role: MemberRoleKey;
  organizations: Array<WorkspaceSummary & { role: MemberRoleKey }>;
}

export interface Member {
  userId: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  role: MemberRoleKey;
  joinedAt: string;
}

export interface PendingInvitation {
  id: string;
  email: string;
  role: MemberRoleKey;
  expiresAt: string;
}

export interface SentInvitation extends PendingInvitation {
  emailSent: boolean;
  signUpUrl: string;
}

export interface ClaimedDomain {
  id: string;
  domain: string;
  autoJoin: boolean;
  role: "member" | "admin";
}

export interface Billing {
  enabled: boolean;
  plan: PlanKey;
  status: string | null;
  seatsUsed: number;
  seatLimit: number | null;
  seatQuantity: number | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  hasBillingAccount: boolean;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new ApiError(res.status, body.message ?? `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

/** Full-page navigations: the API redirects to WorkOS and back. */
export function loginUrl(opts: {
  returnTo?: string;
  provider?: "google";
  screen?: "sign-in" | "sign-up";
  email?: string;
}) {
  const params = new URLSearchParams();
  if (opts.returnTo) params.set("returnTo", opts.returnTo);
  if (opts.provider) params.set("provider", opts.provider);
  if (opts.screen) params.set("screen", opts.screen);
  if (opts.email) params.set("email", opts.email);
  return `/api/v1/auth/login?${params}`;
}

export const api = {
  authConfig: () => request<{ enabled: boolean }>("/v1/auth/config"),
  /** Null when signed out. */
  me: async () => {
    try {
      return await request<Me>("/v1/auth/me");
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 503)) return null;
      throw err;
    }
  },
  logout: () => request<{ logoutUrl: string }>("/v1/auth/logout", json("POST")),
  createWorkspace: (name: string) =>
    request<WorkspaceSummary>("/v1/workspaces", json("POST", { name })),
  switchWorkspace: (id: string) =>
    request<{ organizationId: string }>(`/v1/workspaces/${id}/switch`, json("POST")),
  renameWorkspace: (name: string) =>
    request<WorkspaceSummary>("/v1/workspace", json("PATCH", { name })),
  members: () => request<Member[]>("/v1/workspace/members"),
  changeRole: (userId: string, role: MemberRoleKey) =>
    request(`/v1/workspace/members/${userId}`, json("PATCH", { role })),
  removeMember: (userId: string) => request(`/v1/workspace/members/${userId}`, json("DELETE")),
  invitations: () => request<PendingInvitation[]>("/v1/workspace/invitations"),
  invite: (email: string, role: MemberRoleKey) =>
    request<SentInvitation>("/v1/workspace/invitations", json("POST", { email, role })),
  revokeInvitation: (id: string) => request(`/v1/workspace/invitations/${id}`, json("DELETE")),
  domains: () => request<ClaimedDomain[]>("/v1/workspace/domains"),
  addDomain: (domain: string, role: "member" | "admin") =>
    request<ClaimedDomain>("/v1/workspace/domains", json("POST", { domain, role, autoJoin: true })),
  updateDomain: (id: string, patch: Partial<Pick<ClaimedDomain, "autoJoin" | "role">>) =>
    request<ClaimedDomain>(`/v1/workspace/domains/${id}`, json("PATCH", patch)),
  removeDomain: (id: string) => request(`/v1/workspace/domains/${id}`, json("DELETE")),
  plans: () => request<{ enabled: boolean; plans: PlanDefinition[] }>("/v1/billing/plans"),
  billing: () => request<Billing>("/v1/billing"),
  checkout: (plan: SelfServePlanKey) =>
    request<{ url: string }>("/v1/billing/checkout", json("POST", { plan })),
  billingPortal: () => request<{ url: string }>("/v1/billing/portal", json("POST")),

  templates: () => request<PlayTemplate[]>("/v1/plays/templates"),
  runTemplate: (slug: string, area: PlayArea) =>
    request<PlayRunResult>(`/v1/plays/templates/${encodeURIComponent(slug)}/preview`, {
      method: "POST",
      body: JSON.stringify({ area }),
    }),
  sources: () => request<SourceStatus[]>("/v1/signals/sources"),
  bids: (filters: { state?: string; serviceType?: string; q?: string }) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) if (v) params.set(k, v);
    return request<BidRequestList>(`/v1/bids?${params}`);
  },
  events: (bbox: [number, number, number, number], sinceHours = 168) =>
    request<EventFeatureCollection>(
      `/v1/signals/events?bbox=${bbox.join(",")}&sinceHours=${sinceHours}`,
    ),
};
