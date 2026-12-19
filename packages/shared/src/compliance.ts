/**
 * Outreach guardrails from the business plan. Direct mail and door-knocking are the
 * default channels; calls require a DNC scrub; no bulk texting or autodialer at launch.
 */
export const OUTREACH_CHANNELS = ["mail", "door_knock", "email", "call"] as const;
export type OutreachChannel = (typeof OUTREACH_CHANNELS)[number];

export const DEFAULT_CHANNELS: OutreachChannel[] = ["mail", "door_knock"];

export interface ContactPolicyInput {
  channel: OutreachChannel;
  onNationalDnc?: boolean;
  onStateDnc?: boolean;
  isLitigator?: boolean;
  optedOut?: boolean;
}

export type ContactDecision = { allowed: true } | { allowed: false; reason: string };

export function canContact(input: ContactPolicyInput): ContactDecision {
  if (input.optedOut) return { allowed: false, reason: "Household opted out" };
  if (input.channel === "call") {
    if (input.isLitigator) return { allowed: false, reason: "Number on litigator list" };
    if (input.onNationalDnc || input.onStateDnc) {
      return { allowed: false, reason: "Number on a Do Not Call list" };
    }
  }
  return { allowed: true };
}
