import { Body, Controller, Get, HttpCode, NotFoundException, Param, Post } from "@nestjs/common";
import { z } from "zod";
import {
  PLAY_TEMPLATES,
  getPlayTemplate,
  playAreaSchema,
  playDefinitionSchema,
  type PlayArea,
  type PlayDefinition,
} from "@frontrunner/shared";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { PlaysService } from "./plays.service";

/** The free tier shows 25 rows per play. */
export const FREE_ROW_LIMIT = 25;

const runTemplateSchema = z.object({ area: playAreaSchema });

@Controller("v1/plays")
export class PlaysController {
  constructor(private readonly plays: PlaysService) {}

  @Get("templates")
  templates() {
    return PLAY_TEMPLATES;
  }

  /** Run a custom play definition (Signal Explorer, play builder). */
  @Post("preview")
  @HttpCode(200)
  preview(@Body(new ZodValidationPipe(playDefinitionSchema)) def: PlayDefinition) {
    return this.plays.preview(def, FREE_ROW_LIMIT);
  }

  /** Run a template play over an area the user picked. */
  @Post("templates/:slug/preview")
  @HttpCode(200)
  previewTemplate(
    @Param("slug") slug: string,
    @Body(new ZodValidationPipe(runTemplateSchema)) body: { area: PlayArea },
  ) {
    const template = getPlayTemplate(slug);
    if (!template) throw new NotFoundException(`No template named ${slug}`);
    const def = playDefinitionSchema.parse({ ...template.definition, area: body.area });
    return this.plays.preview(def, FREE_ROW_LIMIT);
  }
}
