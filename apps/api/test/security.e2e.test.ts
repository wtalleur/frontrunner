import "reflect-metadata";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Request } from "express";
import type { DbHandle } from "@frontrunner/db";
import { AppModule } from "../src/app.module";
import { ProvisioningService, type IdentityProfile } from "../src/auth/provisioning.service";
import { SessionService } from "../src/auth/session.service";
import { configureApp } from "../src/bootstrap";
import { ENV } from "../src/config/config.module";
import type { Env } from "../src/config/env";
import { DB_HANDLE } from "../src/database/database.module";

// Attacks from the security review, kept as regression tests. Runs against a real Postgres
// and Redis like the other e2e suites; the session comes from an x-test-user header.
const enabled = Boolean(process.env.DATABASE_URL);

class HeaderSessions extends SessionService {
  override get enabled() {
    return true;
  }
  override async resolve(req: Request) {
    const id = req.header("x-test-user");
    return id ? { workosUserId: id, sessionId: `sess_${id}` } : null;
  }
}

describe.skipIf(!enabled)("Security (e2e)", () => {
  let app: INestApplication;
  let provisioning: ProvisioningService;
  let db: DbHandle;
  const run = randomBytes(4).toString("hex");
  const domain = `sec-${run}.test`;

  const profile = (local: string, at = domain): IdentityProfile => ({
    workosUserId: `user_${local}_${run}`,
    email: `${local}.${run}@${at}`,
    emailVerified: true,
    firstName: local,
    lastName: "Tester",
  });
  const as = (p: IdentityProfile) => ({ "x-test-user": p.workosUserId });
  const http = () => request(app.getHttpServer());

  const customPlay = {
    trade: "roofing",
    area: { type: "zips", zips: ["74133"] },
    fit: [{ field: "yearBuilt", op: "gte", value: 0 }],
  };

  async function setPlan(organizationId: string, plan: "free" | "starter" | "pro") {
    await db.prisma.organization.update({ where: { id: organizationId }, data: { plan } });
  }
  async function userId(p: IdentityProfile) {
    const user = await db.prisma.user.findUniqueOrThrow({
      where: { workosUserId: p.workosUserId },
    });
    return user.id;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SessionService)
      .useFactory({ factory: (env: Env) => new HeaderSessions(env, null), inject: [ENV] })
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

  it("keeps custom plays behind sign-in and a plan that includes them", async () => {
    await http().post("/api/v1/plays/preview").send(customPlay).expect(401);

    const free = profile("free-player");
    const { organizationId } = await provisioning.provision(free);
    const res = await http().post("/api/v1/plays/preview").set(as(free)).send(customPlay);
    expect(res.status).toBe(402);

    await setPlan(organizationId, "pro");
    await http().post("/api/v1/plays/preview").set(as(free)).send(customPlay).expect(200);
  });

  it("refuses a play area the size of a continent", async () => {
    await http()
      .post("/api/v1/plays/templates/storm-response/preview")
      .send({ area: { type: "bbox", bbox: [-180, -90, 180, 90] } })
      .expect(400);
  });

  it("keeps paid geocoding behind sign-in", async () => {
    await http().get("/api/v1/geo/geocode?q=123 Main St Tulsa").expect(401);
  });

  it("does not let a removed member walk back in through domain auto-join", async () => {
    const owner = profile("domain-owner");
    const { organizationId } = await provisioning.provision(owner);
    await setPlan(organizationId, "pro");
    await http().post("/api/v1/workspace/domains").set(as(owner)).send({ domain }).expect(201);

    const fired = profile("fired");
    expect((await provisioning.provision(fired)).joined).toEqual([
      { organizationId, via: "domain" },
    ]);
    await http()
      .delete(`/api/v1/workspace/members/${await userId(fired)}`)
      .set(as(owner))
      .expect(200);
    const again = await provisioning.provision(fired);
    expect(again.joined).toEqual([]);
    expect(again.organizationId).not.toBe(organizationId);

    // Leaving sticks too.
    const leaver = profile("leaver");
    await provisioning.provision(leaver);
    await http()
      .delete(`/api/v1/workspace/members/${await userId(leaver)}`)
      .set({ ...as(leaver), "x-organization-id": organizationId })
      .expect(200);
    expect((await provisioning.provision(leaver)).joined).toEqual([]);

    // A fresh invitation is the way back.
    await http()
      .post("/api/v1/workspace/invitations")
      .set(as(owner))
      .send({ email: fired.email })
      .expect(201);
    expect((await provisioning.provision(fired)).joined).toEqual([
      { organizationId, via: "invitation" },
    ]);
  });

  it("does not hand out more seats than the plan has to simultaneous invitations", async () => {
    const owner = profile("seat-owner", "example.com");
    const { organizationId } = await provisioning.provision(owner);
    await setPlan(organizationId, "starter"); // 2 seats; the owner holds one.
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        http()
          .post("/api/v1/workspace/invitations")
          .set(as(owner))
          .send({ email: `seat${i}.${run}@example.com` }),
      ),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 402)).toHaveLength(5);
  });

  it("keeps an owner when two owners demote each other at once", async () => {
    const a = profile("owner-a", "example.com");
    const b = profile("owner-b", "example.com");
    const { organizationId } = await provisioning.provision(a);
    await setPlan(organizationId, "pro");
    await http()
      .post("/api/v1/workspace/invitations")
      .set(as(a))
      .send({ email: b.email, role: "owner" })
      .expect(201);
    await provisioning.provision(b);
    const [idA, idB] = [await userId(a), await userId(b)];

    await Promise.all([
      http()
        .patch(`/api/v1/workspace/members/${idB}`)
        .set({ ...as(a), "x-organization-id": organizationId })
        .send({ role: "member" }),
      http()
        .patch(`/api/v1/workspace/members/${idA}`)
        .set({ ...as(b), "x-organization-id": organizationId })
        .send({ role: "member" }),
    ]);
    const owners = await db.prisma.membership.count({ where: { organizationId, role: "owner" } });
    expect(owners).toBeGreaterThanOrEqual(1);
  });

  it("rate-limits sign-in by client IP, and a forged X-Forwarded-For doesn't reset it", async () => {
    let last = 0;
    for (let i = 0; i < 31; i++) {
      last = (await http().get("/api/v1/auth/login")).status;
    }
    expect(last).toBe(429);
    const spoofed = await http().get("/api/v1/auth/login").set("x-forwarded-for", "203.0.113.9");
    expect(spoofed.status).toBe(429);
    expect(Number(spoofed.headers["retry-after"])).toBeGreaterThan(0);
  });
});
