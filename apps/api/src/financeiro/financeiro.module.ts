import { Module } from "@nestjs/common";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { CobrancasController } from "./cobrancas/cobrancas.controller.js";
import { CobrancasRepository } from "./cobrancas/cobrancas.repository.js";
import { CobrancasService } from "./cobrancas/cobrancas.service.js";
import { FeriadosController } from "./feriados/feriados.controller.js";
import { FeriadosRepository } from "./feriados/feriados.repository.js";
import { FeriadosService } from "./feriados/feriados.service.js";
import { FinanceiroExportacaoProvider } from "./financeiro-exportacao.provider.js";

@Module({
  imports: [NucleoModule],
  controllers: [FeriadosController, CobrancasController],
  providers: [
    FeriadosRepository,
    FeriadosService,
    CobrancasRepository,
    CobrancasService,
    FinanceiroExportacaoProvider,
  ],
  exports: [FeriadosRepository, FeriadosService, CobrancasRepository, CobrancasService],
})
export class FinanceiroModule {}
