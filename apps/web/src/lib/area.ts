import type { PlayArea } from "@frontrunner/shared";

/** Parses "74012, 74133 74137" into a ZIP area, or returns an error message. */
export function parseZipArea(input: string): PlayArea | string {
  const zips = [...new Set(input.split(/[\s,]+/).filter(Boolean))];
  if (zips.length === 0) return "Enter at least one ZIP code";
  const bad = zips.find((z) => !/^\d{5}$/.test(z));
  if (bad) return `"${bad}" is not a 5-digit ZIP code`;
  if (zips.length > 100) return "Up to 100 ZIP codes at a time";
  return { type: "zips", zips };
}
