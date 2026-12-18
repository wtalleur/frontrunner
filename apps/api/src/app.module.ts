import { Module } from "@nestjs/common";
import { AdminModule } from "./admin/admin.module";
import { ConfigModule } from "./config/config.module";
import { DatabaseModule } from "./database/database.module";
import { GeoModule } from "./geo/geo.module";
import { HealthModule } from "./health/health.module";
import { OutreachModule } from "./outreach/outreach.module";
import { PlaysModule } from "./plays/plays.module";
import { RedisModule } from "./redis/redis.module";
import { SignalsModule } from "./signals/signals.module";
import { TemporalModule } from "./temporal/temporal.module";

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    RedisModule,
    TemporalModule,
    HealthModule,
    SignalsModule,
    PlaysModule,
    OutreachModule,
    GeoModule,
    AdminModule,
  ],
})
export class AppModule {}
