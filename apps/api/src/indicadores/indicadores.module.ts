import { Module } from "@nestjs/common";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { IndicadorAdministrativoService } from "./indicador-administrativo.service.js";
import { IndicadorComercialService } from "./indicador-comercial.service.js";
import { IndicadorFinanceiroService } from "./indicador-financeiro.service.js";
import { IndicadorInicioService } from "./indicador-inicio.service.js";
import { IndicadoresController } from "./indicadores.controller.js";

@Module({
  imports: [NucleoModule],
  controllers: [IndicadoresController],
  providers: [
    IndicadorFinanceiroService,
    IndicadorComercialService,
    IndicadorAdministrativoService,
    IndicadorInicioService,
  ],
  exports: [
    IndicadorFinanceiroService,
    IndicadorComercialService,
    IndicadorAdministrativoService,
    IndicadorInicioService,
  ],
})
export class IndicadoresModule {}
