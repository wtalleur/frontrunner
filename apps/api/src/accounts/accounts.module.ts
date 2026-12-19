import { Module } from "@nestjs/common";
import { WorkspaceController, WorkspacesController } from "./workspace.controller";
import { WorkspaceService } from "./workspace.service";

@Module({
  controllers: [WorkspacesController, WorkspaceController],
  providers: [WorkspaceService],
})
export class AccountsModule {}
