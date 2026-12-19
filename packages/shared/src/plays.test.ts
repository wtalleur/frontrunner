import { describe, expect, it } from "vitest";
import { PLAY_TEMPLATES, playDefinitionSchema } from "./plays";
import { canContact } from "./compliance";

describe("play definitions", () => {
  it("every template is valid once an area is added", () => {
    for (const t of PLAY_TEMPLATES) {
      const parsed = playDefinitionSchema.safeParse({
        ...t.definition,
        area: { type: "zips", zips: ["74012"] },
      });
      expect(parsed.success, t.slug).toBe(true);
    }
  });

  it("rejects fields outside the allow-list", () => {
    const parsed = playDefinitionSchema.safeParse({
      trade: "solar",
      area: { type: "zips", zips: ["85001"] },
      fit: [{ field: "householdRace", op: "eq", value: 1 }],
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects values that don't match the field's kind", () => {
    const area = { type: "zips", zips: ["85001"] };
    for (const fit of [
      { field: "hasSolar", op: "gte", value: 1 },
      { field: "hasSolar", op: "eq", value: 1 },
      { field: "yearBuilt", op: "eq", value: true },
    ]) {
      expect(playDefinitionSchema.safeParse({ trade: "solar", area, fit: [fit] }).success).toBe(
        false,
      );
    }
    expect(
      playDefinitionSchema.safeParse({
        trade: "solar",
        area,
        fit: [{ field: "hasSolar", op: "eq", value: false }],
      }).success,
    ).toBe(true);
  });

  it("rejects a play with no signals", () => {
    const parsed = playDefinitionSchema.safeParse({
      trade: "solar",
      area: { type: "zips", zips: ["85001"] },
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects an inverted bbox", () => {
    const parsed = playDefinitionSchema.safeParse({
      trade: "roofing",
      area: { type: "bbox", bbox: [-95, 36, -96, 37] },
      fit: [{ field: "roofAgeYears", op: "gte", value: 10 }],
    });
    expect(parsed.success).toBe(false);
  });

  it("caps a bbox play area at a metro, not a continent", () => {
    const area = (bbox: number[]) =>
      playDefinitionSchema.safeParse({
        trade: "roofing",
        area: { type: "bbox", bbox },
        fit: [{ field: "roofAgeYears", op: "gte", value: 10 }],
      }).success;
    expect(area([-96.2, 35.8, -95.5, 36.3])).toBe(true);
    expect(area([-180, -90, 180, 90])).toBe(false);
    expect(area([-100, 35, -95, 36])).toBe(false);
  });
});

describe("canContact", () => {
  it("blocks calls to DNC numbers but allows mail", () => {
    expect(canContact({ channel: "call", onNationalDnc: true }).allowed).toBe(false);
    expect(canContact({ channel: "mail", onNationalDnc: true }).allowed).toBe(true);
  });

  it("blocks every channel after an opt-out", () => {
    expect(canContact({ channel: "mail", optedOut: true }).allowed).toBe(false);
  });
});
