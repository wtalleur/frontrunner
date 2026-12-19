import { Global, Module } from "@nestjs/common";
import { BillingController } from "./billing.controller";
import { BillingService } from "./billing.service";
import { stripeProvider } from "./stripe.provider";

/** Global so any module can read billing state. */
@Global()
@Module({
  controllers: [BillingController],
  providers: [stripeProvider, BillingService],
  exports: [stripeProvider, BillingService],
})
export class BillingModule {}
