import { Module } from "@nestjs/common";
import { FinanceiroModule } from "../financeiro/financeiro.module.js";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { AjudaController } from "./ajuda.controller.js";
import { AjudaService } from "./ajuda.service.js";

@Module({
  imports: [NucleoModule, FinanceiroModule],
  controllers: [AjudaController],
  providers: [AjudaService],
  exports: [AjudaService],
})
export class AjudaModule {}
