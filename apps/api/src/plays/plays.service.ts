import { Inject, Injectable } from "@nestjs/common";
import { createHash } from "node:crypto";
import {
  scoreHousehold,
  type EventSignalKey,
  type PlayDefinition,
  type ScoreReason,
} from "@frontrunner/shared";
import type { DbHandle } from "@frontrunner/db";
import { DB_HANDLE } from "../database/database.module";
import { CacheService } from "../redis/cache.service";
import { buildCandidateQuery, type CandidateRow } from "./play-query";

/** Upper bound on households scored per preview; enough for a metro-sized area. */
const MAX_CANDIDATES = 5000;

export interface HouseholdResult {
  parcelId: string;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  /** Blurred unless the account unlocked this household. */
  owner: string | null;
  yearBuilt: number | null;
  location: { lat: number; lng: number };
  score: number;
  reasons: ScoreReason[];
}

export interface PlayRunResult {
  total: number;
  truncated: boolean;
  households: HouseholdResult[];
}

@Injectable()
export class PlaysService {
  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    private readonly cache: CacheService,
  ) {}

  /** Runs a play for the public Signal Explorer: owners blurred, results capped. */
  async preview(def: PlayDefinition, rowLimit: number): Promise<PlayRunResult> {
    const key = `play-preview:v1:${hash({ def, rowLimit })}`;
    return this.cache.getOrSet(key, 300, () => this.run(def, rowLimit, { revealOwners: false }));
  }

  async run(
    def: PlayDefinition,
    rowLimit: number,
    opts: { revealOwners: boolean },
  ): Promise<PlayRunResult> {
    const result = await this.handle.db.execute<CandidateRow>(
      buildCandidateQuery(def, MAX_CANDIDATES),
    );
    const now = new Date();

    const scored = result.rows
      .map((row): HouseholdResult => {
        const { score, reasons } = scoreHousehold(
          def.events,
          row.events.map((e) => ({
            signal: e.signal as EventSignalKey,
            severity: e.severity,
            occurredAt: new Date(e.occurredAt),
          })),
          now,
        );
        return {
          parcelId: row.id,
          address: row.address_line,
          city: row.city,
          state: row.state,
          zip: row.zip,
          owner: opts.revealOwners ? row.owner_name : blurName(row.owner_name),
          yearBuilt: row.year_built,
          location: { lat: Number(row.lat), lng: Number(row.lng) },
          score,
          reasons,
        };
      })
      .sort((a, b) => b.score - a.score);

    return {
      total: scored.length,
      truncated: result.rows.length >= MAX_CANDIDATES,
      households: scored.slice(0, rowLimit),
    };
  }
}

export function blurName(name: string | null): string | null {
  if (!name) return null;
  return name
    .split(/\s+/)
    .map((part) => (part.length ? `${part[0]}${"•".repeat(Math.max(2, part.length - 1))}` : part))
    .join(" ");
}

function hash(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 32);
}
