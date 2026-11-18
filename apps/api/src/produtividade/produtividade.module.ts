import { Module } from "@nestjs/common";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { KanbanController } from "./kanban/kanban.controller.js";
import { KanbanRepository } from "./kanban/kanban.repository.js";
import { KanbanService } from "./kanban/kanban.service.js";

@Module({
  imports: [NucleoModule],
  controllers: [KanbanController],
  providers: [KanbanRepository, KanbanService],
  exports: [KanbanRepository, KanbanService],
})
export class ProdutividadeModule {}
