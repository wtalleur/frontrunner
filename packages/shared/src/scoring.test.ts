import { describe, expect, it } from "vitest";
import { eventFilterSchema } from "./plays";
import { FIT_BASE_SCORE, scoreHousehold } from "./scoring";

const now = new Date("2026-06-10T12:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);

describe("scoreHousehold", () => {
  const filters = [
    eventFilterSchema.parse({ signal: "hail", withinDays: 7, minSeverity: 0.4, weight: 3 }),
    eventFilterSchema.parse({ signal: "high_wind", withinDays: 7, weight: 1 }),
  ];

  it("gives fit-only plays a full score", () => {
    expect(scoreHousehold([], [], now).score).toBe(100);
  });

  it("returns the base score when no event matched", () => {
    expect(scoreHousehold(filters, [], now)).toEqual({ score: FIT_BASE_SCORE, reasons: [] });
  });

  it("scores fresh, severe hail higher than old, mild hail", () => {
    const fresh = scoreHousehold(
      filters,
      [{ signal: "hail", severity: 1, occurredAt: daysAgo(0) }],
      now,
    );
    const old = scoreHousehold(
      filters,
      [{ signal: "hail", severity: 0.5, occurredAt: daysAgo(6) }],
      now,
    );
    expect(fresh.score).toBeGreaterThan(old.score);
    expect(fresh.score).toBe(85); // 40 + 60 * (3/4) * 1
  });

  it("ignores events below the minimum severity or outside the window", () => {
    const result = scoreHousehold(
      filters,
      [
        { signal: "hail", severity: 0.2, occurredAt: daysAgo(1) },
        { signal: "hail", severity: 1, occurredAt: daysAgo(10) },
      ],
      now,
    );
    expect(result.reasons).toHaveLength(0);
  });

  it("explains which signals fired, strongest first", () => {
    const result = scoreHousehold(
      filters,
      [
        { signal: "high_wind", severity: 1, occurredAt: daysAgo(0) },
        { signal: "hail", severity: 1, occurredAt: daysAgo(0) },
      ],
      now,
    );
    expect(result.score).toBe(100);
    expect(result.reasons.map((r) => r.signal)).toEqual(["hail", "high_wind"]);
  });
});
