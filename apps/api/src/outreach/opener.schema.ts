import { z } from "zod";
import { OUTREACH_CHANNELS, PROPERTY_EVENT_SIGNAL_KEYS, TRADE_KEYS } from "@frontrunner/shared";

export const openerRequestSchema = z.object({
  trade: z.enum(TRADE_KEYS),
  businessName: z.string().min(1).max(120),
  channel: z.enum(OUTREACH_CHANNELS),
  city: z.string().max(120).optional(),
  yearBuilt: z.number().int().min(1700).max(2100).optional(),
  reasons: z
    .array(
      z.object({
        signal: z.enum(PROPERTY_EVENT_SIGNAL_KEYS),
        daysAgo: z.number().min(0).max(365),
        severity: z.number().min(0).max(1),
        detail: z.string().max(200).optional(),
      }),
    )
    .min(1)
    .max(10),
});
export type OpenerRequest = z.infer<typeof openerRequestSchema>;
