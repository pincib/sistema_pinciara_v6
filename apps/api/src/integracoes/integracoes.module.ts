import { Module } from "@nestjs/common";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { AdaptadoresDesligados } from "./desligado.adapter.js";
import { IntegracoesController } from "./integracoes.controller.js";

@Module({
  imports: [NucleoModule],
  controllers: [IntegracoesController],
  providers: [AdaptadoresDesligados],
  exports: [AdaptadoresDesligados],
})
export class IntegracoesModule {}
