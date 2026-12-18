import { describe, expect, it } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { playDefinitionSchema } from "@frontrunner/shared";
import { buildCandidateQuery } from "./play-query";
import { blurName } from "./plays.service";

const dialect = new PgDialect();

describe("buildCandidateQuery", () => {
  it("binds every user value as a parameter", () => {
    const def = playDefinitionSchema.parse({
      trade: "roofing",
      area: { type: "zips", zips: ["74012", "74133"] },
      fit: [{ field: "roofAgeYears", op: "gte", value: 10 }],
      events: [{ signal: "hail", withinDays: 7, minSeverity: 0.4 }],
    });
    const { sql, params } = dialect.sqlToQuery(buildCandidateQuery(def, 100));
    expect(sql).toMatch(/p\.zip IN \(\$\d+, \$\d+\)/);
    expect(sql).toContain("EXISTS (SELECT 1 FROM signal_events e");
    expect(sql).not.toContain("74012");
    expect(params).toEqual(expect.arrayContaining(["74012", "74133", 10, "hail", 7, 0.4, 100]));
  });

  it("uses a spatial envelope for bbox areas and skips event joins for fit-only plays", () => {
    const def = playDefinitionSchema.parse({
      trade: "landscaping",
      area: { type: "bbox", bbox: [-96, 35.9, -95.7, 36.2] },
      fit: [{ field: "lotSizeSqft", op: "between", value: [20000, 80000] }],
    });
    const { sql } = dialect.sqlToQuery(buildCandidateQuery(def, 25));
    expect(sql).toContain("ST_MakeEnvelope($1, $2, $3, $4, 4326)");
    expect(sql).toContain("BETWEEN");
    expect(sql).not.toContain("signal_events");
  });
});

describe("blurName", () => {
  it("keeps only initials", () => {
    expect(blurName("Jane Doe")).toBe("J••• D••");
    expect(blurName(null)).toBeNull();
  });
});
