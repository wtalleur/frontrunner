import { Controller, HttpCode, Param, Post, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { SOURCE_KEYS, type SourceKey } from "@frontrunner/shared";
import { AdminGuard } from "../common/admin.guard";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { TemporalService } from "../temporal/temporal.service";

@Controller("v1/admin")
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly temporal: TemporalService) {}

  /** Kick off a source sync outside its schedule (backfills, debugging an adapter). */
  @Post("sources/:key/sync")
  @HttpCode(202)
  sync(@Param("key", new ZodValidationPipe(z.enum(SOURCE_KEYS))) key: SourceKey) {
    return this.temporal.startSourceSync(key);
  }
}
