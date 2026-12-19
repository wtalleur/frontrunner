import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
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
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { PlaysService } from "./plays.service";

/** Signed-out visitors get the Free plan's rows per play. */
export const FREE_ROW_LIMIT = PLANS.free.limits.rowsPerPlay;

function rowLimit(auth: AuthContext | undefined) {
  return auth ? PLANS[auth.organization.plan].limits.rowsPerPlay : FREE_ROW_LIMIT;
}

const runTemplateSchema = z.object({ area: playAreaSchema });

@Controller("v1/plays")
@UseGuards(AuthGuard)
@OptionalAuth()
export class PlaysController {
  constructor(private readonly plays: PlaysService) {}

  @Get("templates")
  templates() {
    return PLAY_TEMPLATES;
  }

  /** Run a custom play definition (Signal Explorer, play builder). */
  @Post("preview")
  @HttpCode(200)
  preview(
    @Body(new ZodValidationPipe(playDefinitionSchema)) def: PlayDefinition,
    @Auth(true) auth: AuthContext | undefined,
  ) {
    return this.plays.preview(def, rowLimit(auth));
  }

  /** Run a template play over an area the user picked. */
  @Post("templates/:slug/preview")
  @HttpCode(200)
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
