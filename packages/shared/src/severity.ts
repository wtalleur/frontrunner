/** Helpers that turn raw source measurements into a 0..1 severity. */

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export const hailSeverity = (inches: number) => clamp01(inches / 2.5);
export const windSeverity = (mph: number) => clamp01((mph - 40) / 50);
export const quakeSeverity = (magnitude: number) => clamp01((magnitude - 2.5) / 3.5);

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
