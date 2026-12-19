import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { openerRequestSchema, type OpenerRequest } from "./opener.schema";
import { OpenerService } from "./opener.service";

@Controller("v1/outreach")
export class OutreachController {
  constructor(private readonly openers: OpenerService) {}

  /** Writes a short opener that cites the signals that fired for a household. */
  @Post("opener")
  @HttpCode(200)
  opener(@Body(new ZodValidationPipe(openerRequestSchema)) body: OpenerRequest) {
    return this.openers.generate(body);
  }
}
