import { Module } from "@nestjs/common";
import { BidsController } from "./bids.controller";
import { SignalsController } from "./signals.controller";

@Module({ controllers: [SignalsController, BidsController] })
export class SignalsModule {}
