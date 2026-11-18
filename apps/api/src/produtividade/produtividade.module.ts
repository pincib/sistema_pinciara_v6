import { Module } from "@nestjs/common";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { AgendaController } from "./agenda/agenda.controller.js";
import { AgendaRepository } from "./agenda/agenda.repository.js";
import { AgendaService } from "./agenda/agenda.service.js";
import { KanbanController } from "./kanban/kanban.controller.js";
import { KanbanRepository } from "./kanban/kanban.repository.js";
import { KanbanService } from "./kanban/kanban.service.js";
import { NotasController } from "./notas/notas.controller.js";
import { NotasRepository } from "./notas/notas.repository.js";
import { NotasService } from "./notas/notas.service.js";
import { ProdutividadeProviders } from "./produtividade.providers.js";

@Module({
  imports: [NucleoModule],
  controllers: [KanbanController, AgendaController, NotasController],
  providers: [
    KanbanRepository,
    KanbanService,
    AgendaRepository,
    AgendaService,
    NotasRepository,
    NotasService,
    ProdutividadeProviders,
  ],
  exports: [
    KanbanRepository,
    KanbanService,
    AgendaRepository,
    AgendaService,
    NotasRepository,
    NotasService,
  ],
})
export class ProdutividadeModule {}
