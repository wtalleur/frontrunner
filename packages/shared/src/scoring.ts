import type { EventFilter } from "./plays";
import type { EventSignalKey } from "./signals";

export interface ObservedEvent {
  signal: EventSignalKey;
  severity: number;
  occurredAt: Date;
}

export interface ScoreReason {
  signal: EventSignalKey;
  severity: number;
  daysAgo: number;
  points: number;
}

export interface ScoreResult {
  score: number;
  reasons: ScoreReason[];
}

/** Every household that passes the fit filters starts here. */
export const FIT_BASE_SCORE = 40;
/** Half-life of an event's contribution, in days. */
export const EVENT_HALF_LIFE_DAYS = 7;

/**
 * v0 heuristic score, 0..100. Fit filters are hard gates applied in SQL, so a household
 * reaching this function already fits; events add points that decay with age and scale
 * with severity and the play's weight. Won-deal feedback replaces this per trade later.
 */
export function scoreHousehold(
  eventFilters: EventFilter[],
  observed: ObservedEvent[],
  now: Date = new Date(),
): ScoreResult {
  const reasons: ScoreReason[] = [];
  const totalWeight = eventFilters.reduce((sum, f) => sum + f.weight, 0);

  for (const filter of eventFilters) {
    const candidates = observed
      .filter((e) => e.signal === filter.signal && e.severity >= filter.minSeverity)
      .map((e) => ({ e, daysAgo: (now.getTime() - e.occurredAt.getTime()) / 86_400_000 }))
      .filter(({ daysAgo }) => daysAgo >= 0 && daysAgo <= filter.withinDays);
    if (candidates.length === 0) continue;

    const best = candidates
      .map(({ e, daysAgo }) => ({
        e,
        daysAgo,
        strength: e.severity * Math.pow(0.5, daysAgo / EVENT_HALF_LIFE_DAYS),
      }))
      .sort((a, b) => b.strength - a.strength)[0]!;

    const share = totalWeight > 0 ? filter.weight / totalWeight : 0;
    const points = (100 - FIT_BASE_SCORE) * share * best.strength;
    reasons.push({
      signal: filter.signal,
      severity: round(best.e.severity, 2),
      daysAgo: round(best.daysAgo, 1),
      points: round(points, 1),
    });
  }

  const eventPoints = reasons.reduce((sum, r) => sum + r.points, 0);
  const score = eventFilters.length === 0 ? 100 : FIT_BASE_SCORE + eventPoints;
  return {
    score: Math.min(100, Math.round(score)),
    reasons: reasons.sort((a, b) => b.points - a.points),
  };
}

function round(n: number, digits: number) {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}
