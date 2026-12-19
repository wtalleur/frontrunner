import { Global, Module } from "@nestjs/common";
import { BillingController } from "./billing.controller";
import { BillingService } from "./billing.service";
import { stripeProvider } from "./stripe.provider";

/** Global so sign-in and member changes can keep Team seat counts in step with Stripe. */
@Global()
@Module({
  controllers: [BillingController],
  providers: [stripeProvider, BillingService],
  exports: [stripeProvider, BillingService],
})
export class BillingModule {}
