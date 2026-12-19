import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../auth/auth.guard";
import { RateLimit, RateLimitGuard } from "../common/rate-limit";
import { z } from "zod";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { GeocodingService } from "./geocoding.service";

const geocodeQuery = z.object({ q: z.string().min(3).max(200) });

@Controller("v1/geo")
export class GeoController {
  constructor(private readonly geocoding: GeocodingService) {}

  /** Signed-in only: every uncached lookup is a paid Google request. */
  @Get("geocode")
  @UseGuards(AuthGuard, RateLimitGuard)
  @RateLimit({ bucket: "geocode", limit: 30, windowSeconds: 60 })
  geocode(@Query(new ZodValidationPipe(geocodeQuery)) { q }: { q: string }) {
    return this.geocoding.geocode(q);
  }
}
