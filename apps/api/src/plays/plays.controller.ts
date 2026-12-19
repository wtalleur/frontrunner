import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { z } from "zod";
import {
  PLAY_TEMPLATES,
  getPlayTemplate,
  playAreaSchema,
  playDefinitionSchema,
  type PlayArea,
  type PlayDefinition,
  PLANS,
} from "@frontrunner/shared";
import { Auth, OptionalAuth } from "../auth/auth.decorators";
import { AuthGuard } from "../auth/auth.guard";
import type { AuthContext } from "../auth/auth.types";
import { RateLimit, RateLimitGuard } from "../common/rate-limit";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { PlaysService } from "./plays.service";

/** Signed-out visitors get the Free plan's rows per play. */
export const FREE_ROW_LIMIT = PLANS.free.limits.rowsPerPlay;

function rowLimit(auth: AuthContext | undefined) {
  return auth ? PLANS[auth.organization.plan].limits.rowsPerPlay : FREE_ROW_LIMIT;
}

const runTemplateSchema = z.object({ area: playAreaSchema });

/** 402: custom plays are a paid feature. The web app shows an upgrade prompt. */
export class CustomPlaysNotInPlanException extends HttpException {
  constructor() {
    super(
      "Custom plays are on the Pro and Scale plans. Upgrade, or run a template play.",
      HttpStatus.PAYMENT_REQUIRED,
    );
  }
}

@Controller("v1/plays")
@UseGuards(AuthGuard)
@OptionalAuth()
export class PlaysController {
  constructor(private readonly plays: PlaysService) {}

  @Get("templates")
  templates() {
    return PLAY_TEMPLATES;
  }

  /** Run a custom play definition (play builder). Signed-in, on a plan with custom plays. */
  @Post("preview")
  @HttpCode(200)
  @UseGuards(RateLimitGuard)
  @RateLimit({ bucket: "play-preview", limit: 30, windowSeconds: 60 })
  preview(
    @Body(new ZodValidationPipe(playDefinitionSchema)) def: PlayDefinition,
    @Auth(true) auth: AuthContext | undefined,
  ) {
    if (!auth) throw new UnauthorizedException("Sign in to build a custom play.");
    if (!PLANS[auth.organization.plan].limits.customPlays) {
      throw new CustomPlaysNotInPlanException();
    }
    return this.plays.preview(def, rowLimit(auth));
  }

  /** Run a template play over an area the user picked. */
  @Post("templates/:slug/preview")
  @HttpCode(200)
  @UseGuards(RateLimitGuard)
  @RateLimit({ bucket: "play-preview", limit: 30, windowSeconds: 60 })
  previewTemplate(
    @Param("slug") slug: string,
    @Body(new ZodValidationPipe(runTemplateSchema)) body: { area: PlayArea },
    @Auth(true) auth: AuthContext | undefined,
  ) {
    const template = getPlayTemplate(slug);
    if (!template) throw new NotFoundException(`No template named ${slug}`);
    const def = playDefinitionSchema.parse({ ...template.definition, area: body.area });
    return this.plays.preview(def, rowLimit(auth));
  }
}
