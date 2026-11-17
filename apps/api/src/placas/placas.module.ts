import { Module } from "@nestjs/common";
import { CadastrosModule } from "../cadastros/cadastros.module.js";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { PlacaLixeiraBuscaProvider } from "./placa-lixeira-busca.provider.js";
import { PlacasController } from "./placas.controller.js";
import { PlacasRepository } from "./placas.repository.js";
import { PlacasService } from "./placas.service.js";

@Module({
  imports: [NucleoModule, CadastrosModule],
  controllers: [PlacasController],
  providers: [PlacasRepository, PlacasService, PlacaLixeiraBuscaProvider],
  exports: [PlacasRepository, PlacasService],
})
export class PlacasModule {}
