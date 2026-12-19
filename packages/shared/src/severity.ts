/** Helpers that turn raw source measurements into a 0..1 severity. */

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export const hailSeverity = (inches: number) => clamp01(inches / 2.5);
export const windSeverity = (mph: number) => clamp01((mph - 40) / 50);
export const quakeSeverity = (magnitude: number) => clamp01((magnitude - 2.5) / 3.5);

/** Size of a bid request by the sites it covers: 50 or more is 1.0, and one site still counts. */
export const bidSeverity = (sites: number) => clamp01(Math.max(sites, 5) / 50);

/** Permit valuation: $50k or more is 1.0. Many permits state no value; those still count. */
export const permitSeverity = (valuationUsd: number | null) =>
  valuationUsd && valuationUsd > 0 ? clamp01(Math.max(valuationUsd, 5000) / 50_000) : 0.3;

export function nwsSeverity(severity: string | null | undefined): number {
  switch (severity) {
    case "Extreme":
      return 1;
    case "Severe":
      return 0.75;
    case "Moderate":
      return 0.5;
    case "Minor":
      return 0.25;
    default:
      return 0.1;
  }
}
