import { Global, Module } from "@nestjs/common";
import { AuthController } from "./auth.controller";
import { AuthGuard } from "./auth.guard";
import { ProvisioningService } from "./provisioning.service";
import { SessionService } from "./session.service";
import { workosProvider } from "./workos.provider";

/** Global so any controller can use `@UseGuards(AuthGuard)`. */
@Global()
@Module({
  controllers: [AuthController],
  providers: [workosProvider, SessionService, ProvisioningService, AuthGuard],
  exports: [workosProvider, SessionService, ProvisioningService, AuthGuard],
})
export class AuthModule {}
