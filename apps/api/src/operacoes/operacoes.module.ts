import { Module } from "@nestjs/common";
import { CadastrosModule } from "../cadastros/cadastros.module.js";
import { ContratosModule } from "../contratos/contratos.module.js";
import { FinanceiroModule } from "../financeiro/financeiro.module.js";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { ManutencoesController } from "./manutencoes/manutencoes.controller.js";
import { ManutencoesRepository } from "./manutencoes/manutencoes.repository.js";
import { ManutencoesService } from "./manutencoes/manutencoes.service.js";
import { OperacoesProviders } from "./operacoes.providers.js";

@Module({
  imports: [NucleoModule, CadastrosModule, ContratosModule, FinanceiroModule],
  controllers: [ManutencoesController],
  providers: [ManutencoesRepository, ManutencoesService, OperacoesProviders],
  exports: [ManutencoesRepository, ManutencoesService],
})
export class OperacoesModule {}
