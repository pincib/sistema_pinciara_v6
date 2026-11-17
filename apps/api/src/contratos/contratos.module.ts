import { Module } from "@nestjs/common";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { ContratosController } from "./contratos.controller.js";
import { ContratosRepository } from "./contratos.repository.js";
import { ContratosService } from "./contratos.service.js";
import { ContratosLixeiraBuscaExportProvider } from "./contratos-lixeira-busca-export.provider.js";

@Module({
  imports: [NucleoModule],
  controllers: [ContratosController],
  providers: [ContratosRepository, ContratosService, ContratosLixeiraBuscaExportProvider],
  exports: [ContratosRepository, ContratosService],
})
export class ContratosModule {}
