/**
 * Workspaces (tenants), roles and who may do what. The API enforces these rules; the web app
 * uses them to hide controls a member can't use.
 */
export const MEMBER_ROLES = ["owner", "admin", "member"] as const;
export type MemberRoleKey = (typeof MEMBER_ROLES)[number];

const ROLE_RANK: Record<MemberRoleKey, number> = { member: 0, admin: 1, owner: 2 };

/** True when `role` is `min` or above (owner > admin > member). */
export function roleAtLeast(role: MemberRoleKey, min: MemberRoleKey): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[min];
}

export function higherRole(a: MemberRoleKey, b: MemberRoleKey): MemberRoleKey {
  return ROLE_RANK[a] >= ROLE_RANK[b] ? a : b;
}

export interface RoleChange {
  actorRole: MemberRoleKey;
  targetRole: MemberRoleKey;
  newRole: MemberRoleKey;
  /** Owners in the workspace before the change. */
  ownerCount: number;
}

/**
 * Returns why a role change is refused, or null when it's allowed. Admins manage members and
 * admins; only owners touch owners; a workspace always keeps at least one owner.
 */
export function roleChangeError(change: RoleChange): string | null {
  const { actorRole, targetRole, newRole, ownerCount } = change;
  if (!roleAtLeast(actorRole, "admin")) return "Only admins and owners can change roles.";
  if ((targetRole === "owner" || newRole === "owner") && actorRole !== "owner") {
    return "Only an owner can add or remove owners.";
  }
  if (targetRole === "owner" && newRole !== "owner" && ownerCount <= 1) {
    return "A workspace needs at least one owner. Make someone else an owner first.";
  }
  return null;
}

/** Same rules for removing someone; `self` lets any member leave. */
export function removalError(
  change: Omit<RoleChange, "newRole"> & { self: boolean },
): string | null {
  const { actorRole, targetRole, ownerCount, self } = change;
  if (targetRole === "owner" && ownerCount <= 1) {
    return "A workspace needs at least one owner. Make someone else an owner first.";
  }
  if (self) return null;
  if (!roleAtLeast(actorRole, "admin")) return "Only admins and owners can remove members.";
  if (targetRole === "owner" && actorRole !== "owner") return "Only an owner can remove an owner.";
  return null;
}

/** Only owners can hand out the owner role. */
export function canInviteAs(actorRole: MemberRoleKey, role: MemberRoleKey): boolean {
  return roleAtLeast(actorRole, "admin") && (role !== "owner" || actorRole === "owner");
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function emailDomain(email: string): string | null {
  const at = email.lastIndexOf("@");
  if (at < 1 || at === email.length - 1) return null;
  return email
    .slice(at + 1)
    .trim()
    .toLowerCase();
}

/**
 * Consumer mailbox providers. A workspace can't claim these for auto-join, or every Gmail user
 * would land in it.
 */
const PUBLIC_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "ymail.com",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "msn.com",
  "aol.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "proton.me",
  "protonmail.com",
  "pm.me",
  "gmx.com",
  "gmx.net",
  "mail.com",
  "zoho.com",
  "yandex.com",
  "fastmail.com",
  "hey.com",
  "comcast.net",
  "att.net",
  "verizon.net",
  "sbcglobal.net",
  "cox.net",
  "charter.net",
]);

export function isPublicEmailDomain(domain: string): boolean {
  return PUBLIC_EMAIL_DOMAINS.has(domain.toLowerCase());
}

/** A bare hostname like "acme-roofing.com": lowercase labels, at least one dot. */
export const DOMAIN_PATTERN = /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "workspace"
  );
}
