import "reflect-metadata";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import Stripe from "stripe";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Request } from "express";
import type { DbHandle } from "@frontrunner/db";
import { AppModule } from "../src/app.module";
import { ProvisioningService, type IdentityProfile } from "../src/auth/provisioning.service";
import { SessionService } from "../src/auth/session.service";
import { STRIPE } from "../src/billing/stripe.provider";
import { configureApp } from "../src/bootstrap";
import { ENV } from "../src/config/config.module";
import type { Env } from "../src/config/env";
import { DB_HANDLE } from "../src/database/database.module";

// Runs against a real Postgres (migrated) and Redis, as in CI. WorkOS and Stripe are faked:
// the session comes from an x-test-user header and Stripe's API from an in-memory stub.
const enabled = Boolean(process.env.DATABASE_URL);

const WEBHOOK_SECRET = "whsec_test_secret";
const PRICE_STARTER = "price_starter_test";
const PRICE_PRO = "price_pro_test";
const PRICE_SCALE = "price_scale_test";

class HeaderSessions extends SessionService {
  override get enabled() {
    return true;
  }
  override async resolve(req: Request) {
    const id = req.header("x-test-user");
    return id ? { workosUserId: id, sessionId: `sess_${id}` } : null;
  }
}

function fakeStripe() {
  const subscriptions = new Map<string, Stripe.Subscription>();
  const real = new Stripe("sk_test_fake");
  const stub = {
    webhooks: real.webhooks,
    subscriptions: {
      retrieve: async (id: string) => subscriptions.get(id)!,
      update: async (id: string, params: Stripe.SubscriptionUpdateParams) => {
        const sub = subscriptions.get(id)!;
        const item = sub.items.data[0]!;
        const next = params.items?.[0];
        if (next?.quantity) item.quantity = next.quantity;
        if (next?.price) item.price = { ...item.price, id: next.price };
        return sub;
      },
    },
    customers: { create: async () => ({ id: `cus_${randomBytes(4).toString("hex")}` }) },
    checkout: { sessions: { create: async () => ({ url: "https://checkout.stripe.test/s" }) } },
    billingPortal: { sessions: { create: async () => ({ url: "https://billing.stripe.test/p" }) } },
  };
  function put(id: string, status: string, price: string, organizationId: string, quantity = 1) {
    subscriptions.set(id, {
      id,
      object: "subscription",
      status,
      customer: `cus_for_${organizationId.slice(0, 8)}`,
      cancel_at_period_end: false,
      metadata: { organizationId },
      items: {
        data: [
          { id: `si_${id}`, quantity, price: { id: price }, current_period_end: 1_900_000_000 },
        ],
      },
    } as unknown as Stripe.Subscription);
  }
  return { stub, put, signer: real.webhooks };
}

describe.skipIf(!enabled)("Accounts, invitations and billing (e2e)", () => {
  let app: INestApplication;
  let provisioning: ProvisioningService;
  let db: DbHandle;
  const stripe = fakeStripe();
  const run = randomBytes(4).toString("hex");
  const domain = `acme-${run}.test`;

  const profile = (local: string, at: string, verified = true): IdentityProfile => ({
    workosUserId: `user_${local}_${run}`,
    email: `${local}.${run}@${at}`,
    emailVerified: verified,
    firstName: local,
    lastName: "Tester",
  });
  const owner = profile("owner", domain);
  const as = (p: IdentityProfile) => ({ "x-test-user": p.workosUserId });
  let ownerOrg: string;

  beforeAll(async () => {
    Object.assign(process.env, {
      STRIPE_SECRET_KEY: "sk_test_fake",
      STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
      STRIPE_PRICE_STARTER: PRICE_STARTER,
      STRIPE_PRICE_PRO: PRICE_PRO,
      STRIPE_PRICE_SCALE: PRICE_SCALE,
    });
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SessionService)
      .useFactory({ factory: (env: Env) => new HeaderSessions(env, null), inject: [ENV] })
      .overrideProvider(STRIPE)
      .useValue(stripe.stub)
      .compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    configureApp(app, app.get<Env>(ENV));
    await app.init();
    provisioning = app.get(ProvisioningService);
    db = app.get<DbHandle>(DB_HANDLE);
  });

  afterAll(async () => {
    await app?.close();
  });

  const http = () => request(app.getHttpServer());

  function signedEvent(type: string, object: object) {
    const payload = JSON.stringify({
      id: `evt_${randomBytes(6).toString("hex")}`,
      object: "event",
      type,
      data: { object },
    });
    const header = stripe.signer.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
    return { payload, header };
  }

  it("gives a first-time user a personal workspace they own", async () => {
    const result = await provisioning.provision(owner);
    expect(result.createdWorkspace).toBe(true);
    ownerOrg = result.organizationId;

    const me = await http().get("/api/v1/auth/me").set(as(owner)).expect(200);
    expect(me.body.role).toBe("owner");
    expect(me.body.organization).toMatchObject({ id: ownerOrg, plan: "free" });
  });

  it("requires a session", async () => {
    await http().get("/api/v1/auth/me").expect(401);
    await http().get("/api/v1/workspace/members").expect(401);
  });

  const subId = () => `sub_${run}`;
  async function webhook(type: string, status: string, price: string) {
    stripe.put(subId(), status, price, ownerOrg);
    const { payload, header } = signedEvent(type, { id: subId() });
    return http()
      .post("/api/v1/billing/webhook")
      .set("stripe-signature", header)
      .set("content-type", "application/json")
      .send(payload)
      .expect(200);
  }

  it("refuses invitations beyond the plan's seats", async () => {
    // Free has one seat, and the owner holds it.
    const res = await http()
      .post("/api/v1/workspace/invitations")
      .set(as(owner))
      .send({ email: `extra.${run}@example.com` })
      .expect(402);
    expect(res.body.message).toMatch(/Upgrade/);
  });

  it("moves the workspace to Pro from a signed Stripe webhook, once per event", async () => {
    await http()
      .post("/api/v1/billing/webhook")
      .set("stripe-signature", "t=1,v1=bad")
      .set("content-type", "application/json")
      .send("{}")
      .expect(400);

    stripe.put(subId(), "active", PRICE_PRO, ownerOrg);
    const { payload, header } = signedEvent("customer.subscription.created", { id: subId() });
    const send = () =>
      http()
        .post("/api/v1/billing/webhook")
        .set("stripe-signature", header)
        .set("content-type", "application/json")
        .send(payload)
        .expect(200);
    expect((await send()).body).toEqual({ received: true });
    expect((await send()).body).toEqual({ received: true, duplicate: true });

    const billing = await http().get("/api/v1/billing").set(as(owner)).expect(200);
    expect(billing.body).toMatchObject({ plan: "pro", status: "active", seatLimit: 5 });
  });

  it("provisions an invited email into the inviting workspace", async () => {
    const invitee = profile("invitee", "gmail.com");
    const res = await http()
      .post("/api/v1/workspace/invitations")
      .set(as(owner))
      .send({ email: invitee.email.toUpperCase(), role: "admin" })
      .expect(201);
    expect(res.body).toMatchObject({ email: invitee.email, role: "admin", emailSent: false });

    const result = await provisioning.provision(invitee);
    expect(result).toMatchObject({ organizationId: ownerOrg, createdWorkspace: false });
    expect(result.joined).toEqual([{ organizationId: ownerOrg, via: "invitation" }]);

    const members = await http().get("/api/v1/workspace/members").set(as(owner)).expect(200);
    expect(members.body.map((m: { role: string }) => m.role).sort()).toEqual(["admin", "owner"]);
  });

  it("does not accept an invitation for an unverified email", async () => {
    const unverified = profile("unverified", "gmail.com", false);
    await http()
      .post("/api/v1/workspace/invitations")
      .set(as(owner))
      .send({ email: unverified.email })
      .expect(201);
    const result = await provisioning.provision(unverified);
    expect(result.organizationId).not.toBe(ownerOrg);
    expect(result.createdWorkspace).toBe(true);
  });

  it("enforces roles", async () => {
    const invitee = profile("invitee", "gmail.com");
    const ownerUser = await db.prisma.user.findUniqueOrThrow({
      where: { workosUserId: owner.workosUserId },
    });
    // An admin can't demote an owner, and the last owner can't demote themselves.
    await http()
      .patch(`/api/v1/workspace/members/${ownerUser.id}`)
      .set(as(invitee))
      .send({ role: "member" })
      .expect(403);
    await http()
      .patch(`/api/v1/workspace/members/${ownerUser.id}`)
      .set(as(owner))
      .send({ role: "admin" })
      .expect(403);
    // An admin can't invite an owner.
    await http()
      .post("/api/v1/workspace/invitations")
      .set(as(invitee))
      .send({ email: `boss.${run}@example.com`, role: "owner" })
      .expect(403);
  });

  it("refuses a workspace the caller doesn't belong to", async () => {
    const stranger = profile("stranger", "gmail.com");
    const { organizationId } = await provisioning.provision(stranger);
    await http()
      .get("/api/v1/workspace")
      .set({ ...as(owner), "x-organization-id": organizationId })
      .expect(403);
  });

  it("only lets a verified address at the domain claim it", async () => {
    await http()
      .post("/api/v1/workspace/domains")
      .set(as(owner))
      .send({ domain: "gmail.com" })
      .expect(400);
    await http()
      .post("/api/v1/workspace/domains")
      .set(as(owner))
      .send({ domain: `other-${run}.test` })
      .expect(403);
    const res = await http()
      .post("/api/v1/workspace/domains")
      .set(as(owner))
      .send({ domain: domain.toUpperCase() })
      .expect(201);
    expect(res.body).toMatchObject({ domain, autoJoin: true, role: "member" });
  });

  it("auto-joins a new colleague by email domain", async () => {
    // Owner, admin and one pending invitation hold 3 of Pro's 5 seats.
    const colleague = profile("colleague", domain);
    const result = await provisioning.provision(colleague);
    expect(result.joined).toEqual([{ organizationId: ownerOrg, via: "domain" }]);
  });

  it("switches plans in place and only for admins", async () => {
    const colleague = profile("colleague", domain);
    await http()
      .post("/api/v1/billing/checkout")
      .set(as(colleague))
      .send({ plan: "starter" })
      .expect(403);
    await http()
      .post("/api/v1/billing/checkout")
      .set(as(owner))
      .send({ plan: "scale" })
      .expect(400);
    const res = await http()
      .post("/api/v1/billing/checkout")
      .set(as(owner))
      .send({ plan: "starter" })
      .expect(200);
    expect(res.body.url).toMatch(/\/settings\/billing\?changed=starter$/);
    const org = await db.prisma.organization.findUniqueOrThrow({ where: { id: ownerOrg } });
    expect(org.plan).toBe("starter");
  });

  it("skips domain auto-join when the plan has no free seat", async () => {
    // Starter has 2 seats and 4 are taken.
    const late = profile("late", domain);
    const result = await provisioning.provision(late);
    expect(result.joined).toEqual([]);
    expect(result.organizationId).not.toBe(ownerOrg);
  });

  it("maps a sales-created Scale subscription to Scale", async () => {
    await webhook("customer.subscription.updated", "active", PRICE_SCALE);
    const billing = await http().get("/api/v1/billing").set(as(owner)).expect(200);
    expect(billing.body).toMatchObject({ plan: "scale", seatLimit: null });
    await http().post("/api/v1/billing/checkout").set(as(owner)).send({ plan: "pro" }).expect(400);
  });

  it("drops back to Free when the subscription is canceled", async () => {
    await webhook("customer.subscription.deleted", "canceled", PRICE_SCALE);
    const org = await db.prisma.organization.findUniqueOrThrow({ where: { id: ownerOrg } });
    expect(org.plan).toBe("free");
  });

  it("starts Checkout when there is no live subscription", async () => {
    const res = await http()
      .post("/api/v1/billing/checkout")
      .set(as(owner))
      .send({ plan: "pro" })
      .expect(200);
    expect(res.body.url).toMatch(/^https:\/\/checkout\.stripe\.test/);
  });

  it("refuses cross-origin writes that carry the session cookie", async () => {
    await http()
      .post("/api/v1/auth/logout")
      .set("cookie", "fr_session=anything")
      .set("origin", "https://evil.example")
      .expect(403);
  });
});
