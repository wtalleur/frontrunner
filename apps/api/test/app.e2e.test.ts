import "reflect-metadata";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/bootstrap";
import { ENV } from "../src/config/config.module";
import { DB_HANDLE } from "../src/database/database.module";
import { ensureSignalSources, type DbHandle } from "@frontrunner/db";
import type { Env } from "../src/config/env";

// Runs against a real Postgres (migrated + seeded) and Redis, as in CI.
const enabled = Boolean(process.env.DATABASE_URL);

describe.skipIf(!enabled)("API (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    configureApp(app, app.get<Env>(ENV));
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it("reports ready when Postgres and Redis are up", async () => {
    const res = await request(app.getHttpServer()).get("/readyz").expect(200);
    expect(res.body.checks).toEqual({ postgres: "ok", redis: "ok" });
  });

  it("lists template plays", async () => {
    const res = await request(app.getHttpServer()).get("/api/v1/plays/templates").expect(200);
    expect(res.body.map((t: { slug: string }) => t.slug)).toContain("storm-response");
  });

  it("runs a template play with owners blurred and rows capped", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/plays/templates/big-yards-new-owners/preview")
      .send({ area: { type: "bbox", bbox: [-113, 33, -111, 34] } })
      .expect(200);
    expect(res.body.households.length).toBeLessThanOrEqual(25);
    for (const h of res.body.households) expect(h.owner ?? "").not.toMatch(/Owner/);
  });

  it("scores households inside a fresh hail footprint", async () => {
    const { prisma } = app.get<DbHandle>(DB_HANDLE);
    await ensureSignalSources(prisma);
    await prisma.$executeRaw`
      INSERT INTO signal_events (source_key, source_record_id, signal, severity, headline, footprint, occurred_at)
      VALUES ('nws_alerts', 'e2e-hail', 'hail', 0.8, 'E2E hail',
              ST_MakeEnvelope(-96, 35.9, -95.7, 36.2, 4326), now() - interval '1 day')
      ON CONFLICT (source_key, source_record_id, signal) DO UPDATE SET occurred_at = EXCLUDED.occurred_at`;

    const res = await request(app.getHttpServer())
      .post("/api/v1/plays/templates/storm-response/preview")
      .send({ area: { type: "bbox", bbox: [-96.2, 35.8, -95.5, 36.3] } })
      .expect(200);
    expect(res.body.total).toBeGreaterThan(0);
    const top = res.body.households[0];
    expect(top.reasons[0]).toMatchObject({ signal: "hail", severity: 0.8 });
    expect(top.score).toBeGreaterThan(40);
  });

  it("rejects plays that filter on fields outside the allow-list", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/plays/preview")
      .send({
        trade: "solar",
        area: { type: "zips", zips: ["85044"] },
        fit: [{ field: "income", op: "gte", value: 1 }],
      })
      .expect(400);
  });

  it("lists open bid requests, hiding the buyer's contact from signed-out callers", async () => {
    const { prisma } = app.get<DbHandle>(DB_HANDLE);
    await ensureSignalSources(prisma);
    const payload = JSON.stringify({
      program: "E-Rate",
      fundingYear: "2027",
      nickname: null,
      buyer: {
        name: "E2E Example Library",
        type: "Library",
        registryId: "1",
        address: null,
        city: "Tulsa",
        website: null,
      },
      sites: 4,
      services: [],
      serviceTypes: ["Internal Connections"],
      description: null,
      rfpUrls: [],
      contact: { name: "Pat Example", title: null, email: "pat@library.example", phone: null },
      technicalContact: null,
    });
    await prisma.$executeRaw`
      INSERT INTO signal_events (source_key, source_record_id, signal, severity, headline, state, zip, occurred_at, expires_at, payload)
      VALUES ('usac_erate_form_470', 'e2e-open', 'bid_request', 0.1, 'E2E bid', 'OK', '74012',
              now() - interval '2 days', now() + interval '20 days', ${payload}::jsonb),
             ('usac_erate_form_470', 'e2e-closed', 'bid_request', 0.1, 'E2E closed bid', 'OK', '74012',
              now() - interval '40 days', now() - interval '1 day', ${payload}::jsonb)
      ON CONFLICT (source_key, source_record_id, signal) DO UPDATE SET
        occurred_at = EXCLUDED.occurred_at, expires_at = EXCLUDED.expires_at, payload = EXCLUDED.payload`;

    const res = await request(app.getHttpServer())
      .get("/api/v1/bids")
      .query({ state: "ok", serviceType: "Internal Connections", q: "E2E Example" })
      .expect(200);
    expect(res.body.total).toBe(1);
    expect(res.body.bids[0]).toMatchObject({
      buyer: { name: "E2E Example Library" },
      state: "OK",
      contact: null,
    });
    expect(JSON.stringify(res.body)).not.toContain("pat@library.example");

    const none = await request(app.getHttpServer())
      .get("/api/v1/bids")
      .query({ state: "OK", serviceType: "Managed Internal Broadband Services", q: "E2E Example" })
      .expect(200);
    expect(none.body.total).toBe(0);
    await request(app.getHttpServer()).get("/api/v1/bids").query({ state: "Oklahoma" }).expect(400);
  });

  it("keeps organization signals out of household plays", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/plays/preview")
      .send({
        trade: "it_networking",
        area: { type: "zips", zips: ["74012"] },
        events: [{ signal: "bid_request", withinDays: 30 }],
      })
      .expect(400);
  });

  it("protects admin routes", async () => {
    await request(app.getHttpServer()).post("/api/v1/admin/sources/nws_alerts/sync").expect(401);
  });
});
