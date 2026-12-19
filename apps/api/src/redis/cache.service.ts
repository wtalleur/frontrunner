import { Inject, Injectable, Logger } from "@nestjs/common";
import type Redis from "ioredis";
import { REDIS } from "./redis.tokens";

/**
 * Read-through JSON cache. Redis being down must never take the API down, so every
 * cache failure falls back to computing the value.
 */
@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async getOrSet<T>(key: string, ttlSeconds: number, compute: () => Promise<T>): Promise<T> {
    try {
      const hit = await this.redis.get(key);
      if (hit !== null) return JSON.parse(hit) as T;
    } catch (err) {
      this.logger.warn(`cache read failed for ${key}: ${(err as Error).message}`);
    }
    const value = await compute();
    try {
      await this.redis.set(key, JSON.stringify(value), "EX", ttlSeconds);
    } catch (err) {
      this.logger.warn(`cache write failed for ${key}: ${(err as Error).message}`);
    }
    return value;
  }
}
