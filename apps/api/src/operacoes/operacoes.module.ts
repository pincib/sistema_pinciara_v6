import { Module } from "@nestjs/common";
import { CadastrosModule } from "../cadastros/cadastros.module.js";
import { ContratosModule } from "../contratos/contratos.module.js";
import { FinanceiroModule } from "../financeiro/financeiro.module.js";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { ManutencoesController } from "./manutencoes/manutencoes.controller.js";
import { ManutencoesRepository } from "./manutencoes/manutencoes.repository.js";
import { ManutencoesService } from "./manutencoes/manutencoes.service.js";
import { OperacoesProviders } from "./operacoes.providers.js";
import { SegurosController } from "./seguros/seguros.controller.js";
import { SegurosRepository } from "./seguros/seguros.repository.js";
import { SegurosService } from "./seguros/seguros.service.js";
import { TributosController } from "./tributos/tributos.controller.js";
import { TributosRepository } from "./tributos/tributos.repository.js";
import { TributosService } from "./tributos/tributos.service.js";
import { TrocasController } from "./trocas/trocas.controller.js";
import { TrocasRepository } from "./trocas/trocas.repository.js";
import { TrocasService } from "./trocas/trocas.service.js";
import { VistoriasController } from "./vistorias/vistorias.controller.js";
import { VistoriasRepository } from "./vistorias/vistorias.repository.js";
import { VistoriasService } from "./vistorias/vistorias.service.js";

@Module({
  imports: [NucleoModule, CadastrosModule, ContratosModule, FinanceiroModule],
  controllers: [
    ManutencoesController,
    VistoriasController,
    SegurosController,
    TributosController,
    TrocasController,
  ],
  providers: [
    ManutencoesRepository,
    ManutencoesService,
    VistoriasRepository,
    VistoriasService,
    SegurosRepository,
    SegurosService,
    TributosRepository,
    TributosService,
    TrocasRepository,
    TrocasService,
    OperacoesProviders,
  ],
  exports: [
    ManutencoesRepository,
    ManutencoesService,
    VistoriasRepository,
    VistoriasService,
    SegurosRepository,
    SegurosService,
    TributosRepository,
    TributosService,
    TrocasRepository,
    TrocasService,
  ],
})
export class OperacoesModule {}
