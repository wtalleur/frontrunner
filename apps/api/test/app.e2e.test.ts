import "reflect-metadata";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/bootstrap";
import { ENV } from "../src/config/config.module";
import type { Env } from "../src/config/env";

// Runs against a real Postgres (migrated + seeded) and Redis, as in CI.
const enabled = Boolean(process.env.DATABASE_URL);

describe.skipIf(!enabled)("API (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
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

  it("protects admin routes", async () => {
    await request(app.getHttpServer()).post("/api/v1/admin/sources/nws_alerts/sync").expect(401);
  });
});
