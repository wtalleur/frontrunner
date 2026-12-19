import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Req,
  UseGuards,
  type RawBodyRequest,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { PLAN_KEYS, PLANS, SELF_SERVE_PLAN_KEYS, type SelfServePlanKey } from "@frontrunner/shared";
import { Auth, MinRole } from "../auth/auth.decorators";
import { AuthGuard } from "../auth/auth.guard";
import type { AuthContext } from "../auth/auth.types";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { BillingService } from "./billing.service";

const checkoutSchema = z.object({ plan: z.enum(SELF_SERVE_PLAN_KEYS) });

@Controller("v1/billing")
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  /** Public: the pricing page reads this. */
  @Get("plans")
  plans() {
    return { enabled: this.billing.enabled, plans: PLAN_KEYS.map((key) => PLANS[key]) };
  }

  @Get()
  @UseGuards(AuthGuard)
  summary(@Auth() auth: AuthContext) {
    return this.billing.summary(auth.organization);
  }

  @Post("checkout")
  @HttpCode(200)
  @UseGuards(AuthGuard)
  @MinRole("admin")
  checkout(
    @Auth() auth: AuthContext,
    @Body(new ZodValidationPipe(checkoutSchema)) body: { plan: SelfServePlanKey },
  ) {
    return this.billing.checkout(auth.organization, auth.user, body.plan);
  }

  @Post("portal")
  @HttpCode(200)
  @UseGuards(AuthGuard)
  @MinRole("admin")
  portal(@Auth() auth: AuthContext) {
    return this.billing.portal(auth.organization);
  }

  /** Stripe calls this. Signed with STRIPE_WEBHOOK_SECRET; needs the raw body. */
  @Post("webhook")
  @HttpCode(200)
  webhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers("stripe-signature") signature: string | undefined,
  ) {
    return this.billing.handleWebhook(req.rawBody, signature);
  }
}
