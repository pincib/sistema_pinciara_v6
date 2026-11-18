import { Module } from "@nestjs/common";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { BaixasController } from "./baixas/baixas.controller.js";
import { BaixasService } from "./baixas/baixas.service.js";
import { CobrancasController } from "./cobrancas/cobrancas.controller.js";
import { CobrancasRepository } from "./cobrancas/cobrancas.repository.js";
import { CobrancasService } from "./cobrancas/cobrancas.service.js";
import { DespesasController } from "./despesas/despesas.controller.js";
import { DespesasService } from "./despesas/despesas.service.js";
import { EncargosController } from "./encargos.controller.js";
import { FechamentosController } from "./fechamentos/fechamentos.controller.js";
import { FechamentosService } from "./fechamentos/fechamentos.service.js";
import { FeriadosController } from "./feriados/feriados.controller.js";
import { FeriadosRepository } from "./feriados/feriados.repository.js";
import { FeriadosService } from "./feriados/feriados.service.js";
import { FinanceiroExportacaoProvider } from "./financeiro-exportacao.provider.js";
import { GradeController } from "./grade/grade.controller.js";
import { GradeService } from "./grade/grade.service.js";
import { IrrfController } from "./irrf/irrf.controller.js";
import { IrrfService } from "./irrf/irrf.service.js";
import { RazaoController } from "./razao/razao.controller.js";
import { RazaoService } from "./razao/razao.service.js";
import { ReguaController } from "./regua/regua.controller.js";
import { ReguaService } from "./regua/regua.service.js";
import { RepassesController } from "./repasse/repasses.controller.js";
import { RepassesService } from "./repasse/repasses.service.js";

@Module({
  imports: [NucleoModule],
  controllers: [
    FeriadosController,
    CobrancasController,
    EncargosController,
    BaixasController,
    RazaoController,
    IrrfController,
    RepassesController,
    DespesasController,
    ReguaController,
    FechamentosController,
    GradeController,
  ],
  providers: [
    FeriadosRepository,
    FeriadosService,
    CobrancasRepository,
    CobrancasService,
    RazaoService,
    BaixasService,
    IrrfService,
    RepassesService,
    DespesasService,
    ReguaService,
    FechamentosService,
    GradeService,
    FinanceiroExportacaoProvider,
  ],
  exports: [
    FeriadosRepository,
    FeriadosService,
    CobrancasRepository,
    CobrancasService,
    RazaoService,
    BaixasService,
    IrrfService,
    RepassesService,
    DespesasService,
    ReguaService,
    FechamentosService,
    GradeService,
  ],
})
export class FinanceiroModule {}
