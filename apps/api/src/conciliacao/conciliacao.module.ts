import { Module } from "@nestjs/common";
import { FinanceiroModule } from "../financeiro/financeiro.module.js";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { ConciliacaoController } from "./conciliacao.controller.js";
import { ConciliacaoService } from "./conciliacao.service.js";

@Module({
  imports: [NucleoModule, FinanceiroModule],
  controllers: [ConciliacaoController],
  providers: [ConciliacaoService],
  exports: [ConciliacaoService],
})
export class ConciliacaoModule {}
