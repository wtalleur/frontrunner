import { Controller, Get, Query } from "@nestjs/common";
import { z } from "zod";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { GeocodingService } from "./geocoding.service";

const geocodeQuery = z.object({ q: z.string().min(3).max(200) });

@Controller("v1/geo")
export class GeoController {
  constructor(private readonly geocoding: GeocodingService) {}

  @Get("geocode")
  geocode(@Query(new ZodValidationPipe(geocodeQuery)) { q }: { q: string }) {
    return this.geocoding.geocode(q);
  }
}
