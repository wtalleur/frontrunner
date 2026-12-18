/**
 * Trades are the household-facing businesses Frontrunner sells to. Each trade gets
 * template plays so a new user lands on something that works on day one.
 */
export const TRADES = [
  { key: "roofing", label: "Roofing & exteriors", launchPack: "storm" },
  { key: "restoration", label: "Water, fire & storm restoration", launchPack: "storm" },
  { key: "solar", label: "Solar & batteries", launchPack: "solar" },
  { key: "landscaping", label: "Landscaping & lawn care", launchPack: "outdoor" },
  { key: "tree_care", label: "Tree care", launchPack: "outdoor" },
  { key: "pool_service", label: "Pool service", launchPack: "outdoor" },
  { key: "hvac", label: "HVAC & heat pumps", launchPack: null },
  { key: "windows_insulation", label: "Windows & insulation", launchPack: null },
  { key: "foundation", label: "Foundation repair", launchPack: null },
  { key: "pest_security", label: "Pest control & home security", launchPack: null },
  { key: "movers", label: "Movers", launchPack: null },
  { key: "insurance", label: "Insurance agents", launchPack: null },
] as const;

export type TradeKey = (typeof TRADES)[number]["key"];
export type LaunchPack = "storm" | "solar" | "outdoor";

export const TRADE_KEYS = TRADES.map((t) => t.key) as [TradeKey, ...TradeKey[]];

export function getTrade(key: TradeKey) {
  const trade = TRADES.find((t) => t.key === key);
  if (!trade) throw new Error(`Unknown trade: ${key}`);
  return trade;
}
