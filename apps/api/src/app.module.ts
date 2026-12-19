import { Module } from "@nestjs/common";
import { AccountsModule } from "./accounts/accounts.module";
import { AdminModule } from "./admin/admin.module";
import { AuthModule } from "./auth/auth.module";
import { BillingModule } from "./billing/billing.module";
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
    AuthModule,
    BillingModule,
    AccountsModule,
    HealthModule,
    SignalsModule,
    PlaysModule,
    OutreachModule,
    GeoModule,
    AdminModule,
  ],
})
export class AppModule {}
