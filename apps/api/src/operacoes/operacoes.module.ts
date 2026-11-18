import { Module } from "@nestjs/common";
import { CadastrosModule } from "../cadastros/cadastros.module.js";
import { ContratosModule } from "../contratos/contratos.module.js";
import { FinanceiroModule } from "../financeiro/financeiro.module.js";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { ManutencoesController } from "./manutencoes/manutencoes.controller.js";
import { ManutencoesRepository } from "./manutencoes/manutencoes.repository.js";
import { ManutencoesService } from "./manutencoes/manutencoes.service.js";
import { OperacoesProviders } from "./operacoes.providers.js";
import { VistoriasController } from "./vistorias/vistorias.controller.js";
import { VistoriasRepository } from "./vistorias/vistorias.repository.js";
import { VistoriasService } from "./vistorias/vistorias.service.js";

@Module({
  imports: [NucleoModule, CadastrosModule, ContratosModule, FinanceiroModule],
  controllers: [ManutencoesController, VistoriasController],
  providers: [
    ManutencoesRepository,
    ManutencoesService,
    VistoriasRepository,
    VistoriasService,
    OperacoesProviders,
  ],
  exports: [ManutencoesRepository, ManutencoesService, VistoriasRepository, VistoriasService],
})
export class OperacoesModule {}
