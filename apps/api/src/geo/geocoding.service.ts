import {
  BadGatewayException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ENV } from "../config/config.module";
import type { Env } from "../config/env";
import { CacheService } from "../redis/cache.service";

export interface GeocodeResult {
  formattedAddress: string;
  location: { lat: number; lng: number };
  placeId: string;
  zip: string | null;
  viewport: { north: number; south: number; east: number; west: number } | null;
}

interface GoogleGeocodeResponse {
  status: string;
  error_message?: string;
  results: Array<{
    formatted_address: string;
    place_id: string;
    geometry: {
      location: { lat: number; lng: number };
      viewport?: {
        northeast: { lat: number; lng: number };
        southwest: { lat: number; lng: number };
      };
    };
    address_components: Array<{ short_name: string; types: string[] }>;
  }>;
}

/** Google Geocoding API, US only. Results are cached for 30 days, the most Google's terms allow. */
@Injectable()
export class GeocodingService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly cache: CacheService,
  ) {}

  async geocode(query: string): Promise<GeocodeResult[]> {
    const key = this.env.GOOGLE_MAPS_API_KEY;
    if (!key) throw new ServiceUnavailableException("Geocoding is not configured");
    const normalized = query.trim().toLowerCase().replace(/\s+/g, " ");

    return this.cache.getOrSet(`geocode:v1:${normalized}`, 30 * 86_400, async () => {
      const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
      url.searchParams.set("address", query);
      url.searchParams.set("components", "country:US");
      url.searchParams.set("key", key);

      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new BadGatewayException(`Geocoding failed with HTTP ${res.status}`);
      const body = (await res.json()) as GoogleGeocodeResponse;
      if (body.status === "ZERO_RESULTS") return [];
      if (body.status !== "OK") throw new BadGatewayException(`Geocoding failed: ${body.status}`);

      return body.results.map((r) => ({
        formattedAddress: r.formatted_address,
        location: r.geometry.location,
        placeId: r.place_id,
        zip: r.address_components.find((c) => c.types.includes("postal_code"))?.short_name ?? null,
        viewport: r.geometry.viewport
          ? {
              north: r.geometry.viewport.northeast.lat,
              east: r.geometry.viewport.northeast.lng,
              south: r.geometry.viewport.southwest.lat,
              west: r.geometry.viewport.southwest.lng,
            }
          : null,
      }));
    });
  }
}
