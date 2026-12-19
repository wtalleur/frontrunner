import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from "@nestjs/common";
import Anthropic from "@anthropic-ai/sdk";
import { EVENT_SIGNALS, getTrade } from "@frontrunner/shared";
import { ENV } from "../config/config.module";
import type { Env } from "../config/env";
import type { OpenerRequest } from "./opener.schema";

/**
 * Stable instructions; kept byte-identical across requests so prompt caching can apply
 * once the prompt grows past the minimum cacheable size.
 */
const SYSTEM_PROMPT = `You write the first lines of outreach that a local home-services business sends to a homeowner.

Rules:
- Cite only the facts you are given (signals, dates, property facts). Never invent damage, prices, deadlines or offers.
- Say what happened near the home, not that the home is damaged. "Hail up to 1.75 inches was reported on your street on May 8" is fine; "your roof is damaged" is not.
- No fear tactics, false urgency, or claims of government, insurer or utility affiliation.
- Never mention or infer the owner's race, religion, national origin, sex, disability, familial status, age, income or credit.
- Match the channel: a postcard or letter is 2 to 3 short sentences; an email can add a one-line subject; a door-knock script is what the rep says in the first 15 seconds; a call opener is 2 sentences and asks permission to continue.
- Plain, warm, specific. No emojis. Under 90 words.

Return only the opener text.`;

@Injectable()
export class OpenerService {
  private readonly logger = new Logger(OpenerService.name);
  private readonly client: Anthropic | null;

  constructor(@Inject(ENV) private readonly env: Env) {
    this.client = env.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }) : null;
  }

  async generate(req: OpenerRequest): Promise<{ text: string; model: string }> {
    if (!this.client) throw new ServiceUnavailableException("AI openers are not configured");

    const facts = [
      `Business: ${req.businessName} (${getTrade(req.trade).label})`,
      `Channel: ${req.channel}`,
      req.city ? `Area: ${req.city}` : null,
      req.yearBuilt ? `Home built: ${req.yearBuilt}` : null,
      "Signals that fired for this home:",
      ...req.reasons.map(
        (r) =>
          `- ${EVENT_SIGNALS[r.signal].label}, ${r.daysAgo} days ago, severity ${r.severity} of 1${
            r.detail ? ` (${r.detail})` : ""
          }`,
      ),
    ].filter(Boolean);

    const response = await this.client.beta.messages.create({
      model: this.env.ANTHROPIC_MODEL,
      max_tokens: 16000,
      // Route policy declines to a fallback model inside the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: this.env.ANTHROPIC_EFFORT },
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: facts.join("\n") }],
    });

    if (response.stop_reason === "refusal") {
      this.logger.warn(`opener declined: ${response.stop_details?.category ?? "unknown"}`);
      throw new UnprocessableEntityException("The opener could not be written for this household");
    }

    const text = response.content
      .flatMap((block) => (block.type === "text" ? [block.text] : []))
      .join("")
      .trim();
    return { text, model: response.model };
  }
}
