import { describe, expect, it } from "vitest";
import { hasSeatCapacity, isEntitledStatus, isPaidPlan } from "./billing";
import {
  canInviteAs,
  DOMAIN_PATTERN,
  emailDomain,
  isPublicEmailDomain,
  removalError,
  roleAtLeast,
  roleChangeError,
  slugify,
} from "./tenancy";

describe("roles", () => {
  it("ranks owner above admin above member", () => {
    expect(roleAtLeast("owner", "admin")).toBe(true);
    expect(roleAtLeast("admin", "admin")).toBe(true);
    expect(roleAtLeast("member", "admin")).toBe(false);
  });

  it("lets admins manage members but not owners", () => {
    const base = { actorRole: "admin", ownerCount: 1 } as const;
    expect(roleChangeError({ ...base, targetRole: "member", newRole: "admin" })).toBeNull();
    expect(roleChangeError({ ...base, targetRole: "member", newRole: "owner" })).toMatch(/owner/);
    expect(roleChangeError({ ...base, targetRole: "owner", newRole: "member" })).toMatch(/owner/);
  });

  it("never leaves a workspace without an owner", () => {
    expect(
      roleChangeError({ actorRole: "owner", targetRole: "owner", newRole: "admin", ownerCount: 1 }),
    ).toMatch(/at least one owner/);
    expect(
      roleChangeError({ actorRole: "owner", targetRole: "owner", newRole: "admin", ownerCount: 2 }),
    ).toBeNull();
    expect(
      removalError({ actorRole: "owner", targetRole: "owner", ownerCount: 1, self: true }),
    ).toMatch(/at least one owner/);
  });

  it("lets anyone leave and only admins remove others", () => {
    expect(
      removalError({ actorRole: "member", targetRole: "member", ownerCount: 1, self: true }),
    ).toBeNull();
    expect(
      removalError({ actorRole: "member", targetRole: "member", ownerCount: 1, self: false }),
    ).not.toBeNull();
    expect(
      removalError({ actorRole: "admin", targetRole: "owner", ownerCount: 2, self: false }),
    ).not.toBeNull();
  });

  it("only lets owners invite owners", () => {
    expect(canInviteAs("owner", "owner")).toBe(true);
    expect(canInviteAs("admin", "owner")).toBe(false);
    expect(canInviteAs("admin", "admin")).toBe(true);
    expect(canInviteAs("member", "member")).toBe(false);
  });
});

describe("email domains", () => {
  it("extracts and lowercases the domain", () => {
    expect(emailDomain("Pat@Acme-Roofing.COM")).toBe("acme-roofing.com");
    expect(emailDomain("not-an-email")).toBeNull();
  });

  it("refuses consumer mailbox domains", () => {
    expect(isPublicEmailDomain("gmail.com")).toBe(true);
    expect(isPublicEmailDomain("acme-roofing.com")).toBe(false);
  });

  it("validates bare domains", () => {
    expect(DOMAIN_PATTERN.test("acme-roofing.com")).toBe(true);
    expect(DOMAIN_PATTERN.test("sub.acme.co.uk")).toBe(true);
    expect(DOMAIN_PATTERN.test("https://acme.com")).toBe(false);
    expect(DOMAIN_PATTERN.test("localhost")).toBe(false);
  });

  it("slugifies workspace names", () => {
    expect(slugify("Acme Roofing & Solar, LLC")).toBe("acme-roofing-solar-llc");
    expect(slugify("!!!")).toBe("workspace");
  });
});

describe("plans", () => {
  it("caps seats on Free and Pro but not Team", () => {
    expect(hasSeatCapacity("free", 1)).toBe(true);
    expect(hasSeatCapacity("free", 2)).toBe(false);
    expect(hasSeatCapacity("team", 500)).toBe(true);
  });

  it("keeps paid features on while a card is retried", () => {
    expect(isEntitledStatus("past_due")).toBe(true);
    expect(isEntitledStatus("canceled")).toBe(false);
    expect(isEntitledStatus(null)).toBe(false);
    expect(isPaidPlan("team")).toBe(true);
    expect(isPaidPlan("free")).toBe(false);
  });
});
