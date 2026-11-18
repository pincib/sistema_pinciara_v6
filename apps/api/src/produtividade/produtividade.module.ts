import { Module } from "@nestjs/common";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { AgendaController } from "./agenda/agenda.controller.js";
import { AgendaRepository } from "./agenda/agenda.repository.js";
import { AgendaService } from "./agenda/agenda.service.js";
import { KanbanController } from "./kanban/kanban.controller.js";
import { KanbanRepository } from "./kanban/kanban.repository.js";
import { KanbanService } from "./kanban/kanban.service.js";

@Module({
  imports: [NucleoModule],
  controllers: [KanbanController, AgendaController],
  providers: [KanbanRepository, KanbanService, AgendaRepository, AgendaService],
  exports: [KanbanRepository, KanbanService, AgendaRepository, AgendaService],
})
export class ProdutividadeModule {}
