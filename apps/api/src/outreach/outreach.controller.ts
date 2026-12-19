import { Body, Controller, HttpCode, Post, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../auth/auth.guard";
import { RateLimit, RateLimitGuard } from "../common/rate-limit";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { openerRequestSchema, type OpenerRequest } from "./opener.schema";
import { OpenerService } from "./opener.service";

@Controller("v1/outreach")
export class OutreachController {
  constructor(private readonly openers: OpenerService) {}

  /**
   * Writes a short opener that cites the signals that fired for a household. Signed-in only:
   * every call is a paid model request.
   */
  @Post("opener")
  @HttpCode(200)
  @UseGuards(AuthGuard, RateLimitGuard)
  @RateLimit(
    { bucket: "opener", limit: 10, windowSeconds: 60 },
    { bucket: "opener-daily", limit: 300, windowSeconds: 86_400, per: "organization" },
  )
  opener(@Body(new ZodValidationPipe(openerRequestSchema)) body: OpenerRequest) {
    return this.openers.generate(body);
  }
}
