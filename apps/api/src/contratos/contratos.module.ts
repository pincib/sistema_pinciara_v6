import { Module } from "@nestjs/common";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { ContratosController } from "./contratos.controller.js";
import { ContratosRepository } from "./contratos.repository.js";
import { ContratosService } from "./contratos.service.js";
import { ContratosLixeiraBuscaExportProvider } from "./contratos-lixeira-busca-export.provider.js";
import { ModelosContratoController } from "./documentos/modelos-contrato.controller.js";
import { ModelosDocumentosRepository } from "./documentos/modelos-documentos.repository.js";
import { ModelosDocumentosService } from "./documentos/modelos-documentos.service.js";
import { ContratoEventosRepository } from "./eventos/contrato-eventos.repository.js";
import { ContratoEventosService } from "./eventos/contrato-eventos.service.js";
import { GarantiasController } from "./garantias.controller.js";
import { GarantiasRepository } from "./garantias.repository.js";
import { GarantiasService } from "./garantias.service.js";
import { IndicesEconomicosController } from "./reajustes/indices-economicos.controller.js";
import { IndicesReajustesRepository } from "./reajustes/indices-reajustes.repository.js";
import { IndicesReajustesService } from "./reajustes/indices-reajustes.service.js";

@Module({
  imports: [NucleoModule],
  controllers: [
    ContratosController,
    GarantiasController,
    IndicesEconomicosController,
    ModelosContratoController,
  ],
  providers: [
    ContratosRepository,
    ContratosService,
    GarantiasRepository,
    GarantiasService,
    IndicesReajustesRepository,
    IndicesReajustesService,
    ContratoEventosRepository,
    ContratoEventosService,
    ModelosDocumentosRepository,
    ModelosDocumentosService,
    ContratosLixeiraBuscaExportProvider,
  ],
  exports: [
    ContratosRepository,
    ContratosService,
    GarantiasRepository,
    GarantiasService,
    IndicesReajustesRepository,
    IndicesReajustesService,
    ContratoEventosRepository,
    ContratoEventosService,
    ModelosDocumentosRepository,
    ModelosDocumentosService,
  ],
})
export class ContratosModule {}
