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
import { ObservacoesController } from "./observacoes/observacoes.controller.js";
import { ObservacoesService } from "./observacoes/observacoes.service.js";
import { ProdutividadeProviders } from "./produtividade.providers.js";
import { TabelasLivresController } from "./tabelas-livres/tabelas-livres.controller.js";
import { TabelasLivresRepository } from "./tabelas-livres/tabelas-livres.repository.js";
import { TabelasLivresService } from "./tabelas-livres/tabelas-livres.service.js";

@Module({
  imports: [NucleoModule],
  controllers: [
    KanbanController,
    AgendaController,
    NotasController,
    ObservacoesController,
    TabelasLivresController,
  ],
  providers: [
    KanbanRepository,
    KanbanService,
    AgendaRepository,
    AgendaService,
    NotasRepository,
    NotasService,
    ObservacoesService,
    TabelasLivresRepository,
    TabelasLivresService,
    ProdutividadeProviders,
  ],
  exports: [
    KanbanRepository,
    KanbanService,
    AgendaRepository,
    AgendaService,
    NotasRepository,
    NotasService,
    ObservacoesService,
    TabelasLivresRepository,
    TabelasLivresService,
  ],
})
export class ProdutividadeModule {}
