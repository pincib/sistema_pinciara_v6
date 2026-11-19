import { Module } from "@nestjs/common";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { AtualizacaoBimestralService } from "./atualizacao-bimestral.service.js";
import { NegociosController } from "./negocios.controller.js";

@Module({
  imports: [NucleoModule],
  controllers: [NegociosController],
  providers: [AtualizacaoBimestralService],
  exports: [AtualizacaoBimestralService],
})
export class NegociosModule {}
