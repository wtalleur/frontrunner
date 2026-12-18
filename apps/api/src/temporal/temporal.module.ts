import { Global, Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { TemporalService } from "./temporal.service";

@Global()
@Module({ providers: [TemporalService], exports: [TemporalService] })
export class TemporalModule implements OnApplicationShutdown {
  constructor(@Inject(TemporalService) private readonly temporal: TemporalService) {}

  async onApplicationShutdown() {
    await this.temporal.close();
  }
}
