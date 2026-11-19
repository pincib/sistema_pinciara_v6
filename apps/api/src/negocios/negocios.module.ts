import { Module } from "@nestjs/common";
import { ComercialModule } from "../comercial/comercial.module.js";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { AtualizacaoBimestralService } from "./atualizacao-bimestral.service.js";
import { NegociosController } from "./negocios.controller.js";

@Module({
  imports: [NucleoModule, ComercialModule],
  controllers: [NegociosController],
  providers: [AtualizacaoBimestralService],
  exports: [AtualizacaoBimestralService],
})
export class NegociosModule {}
