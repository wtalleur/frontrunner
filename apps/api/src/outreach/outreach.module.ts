import { Module } from "@nestjs/common";
import { OpenerService } from "./opener.service";
import { OutreachController } from "./outreach.controller";

@Module({ controllers: [OutreachController], providers: [OpenerService] })
export class OutreachModule {}
