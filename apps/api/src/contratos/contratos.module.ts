import { Module } from "@nestjs/common";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { ContratosController } from "./contratos.controller.js";
import { ContratosRepository } from "./contratos.repository.js";
import { ContratosService } from "./contratos.service.js";
import { ContratosLixeiraBuscaExportProvider } from "./contratos-lixeira-busca-export.provider.js";
import { GarantiasController } from "./garantias.controller.js";
import { GarantiasRepository } from "./garantias.repository.js";
import { GarantiasService } from "./garantias.service.js";

@Module({
  imports: [NucleoModule],
  controllers: [ContratosController, GarantiasController],
  providers: [
    ContratosRepository,
    ContratosService,
    GarantiasRepository,
    GarantiasService,
    ContratosLixeiraBuscaExportProvider,
  ],
  exports: [ContratosRepository, ContratosService, GarantiasRepository, GarantiasService],
})
export class ContratosModule {}
