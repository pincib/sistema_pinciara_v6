import { Module } from "@nestjs/common";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { FeriadosController } from "./feriados/feriados.controller.js";
import { FeriadosRepository } from "./feriados/feriados.repository.js";
import { FeriadosService } from "./feriados/feriados.service.js";

@Module({
  imports: [NucleoModule],
  controllers: [FeriadosController],
  providers: [FeriadosRepository, FeriadosService],
  exports: [FeriadosRepository, FeriadosService],
})
export class FinanceiroModule {}
