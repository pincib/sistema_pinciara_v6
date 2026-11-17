import { Controller, Get, Header, Inject, Query } from "@nestjs/common";
import { type SimulacaoEncargosQueryInput, SimulacaoEncargosQuerySchema } from "@pinciara/shared";
import { Modulo, Permite } from "../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../shared-kernel/zod-validacao.pipe.js";
import { CobrancasService } from "./cobrancas/cobrancas.service.js";
import { calcularEncargos } from "./encargos.js";

@Modulo("financeiro")
@Controller("financeiro")
export class EncargosController {
  constructor(
    @Inject(CobrancasService)
    private readonly cobrancasService: CobrancasService,
  ) {}

  @Get("encargos/simulacao")
  @Permite("financeiro", "ler")
  @Header("Cache-Control", "no-store")
  async simular(
    @Query(new ZodValidationPipe(SimulacaoEncargosQuerySchema)) query: SimulacaoEncargosQueryInput,
  ) {
    const cobranca = await this.cobrancasService.buscarPorId(query.cobrancaId);
    const encargos = calcularEncargos({
      valorNominalCentavos: BigInt(cobranca.valor_nominal_centavos),
      vencimentoEfetivoIso: cobranca.vencimento_efetivo,
      dataPagamentoIso: query.dataPagamento,
    });

    return {
      cobranca_id: cobranca.id,
      status: cobranca.status,
      vencimento_efetivo: cobranca.vencimento_efetivo,
      data_pagamento: query.dataPagamento,
      dias_atraso: encargos.diasAtraso,
      valor_nominal_centavos: cobranca.valor_nominal_centavos,
      multa_centavos: encargos.multaCentavos.toString(),
      juros_centavos: encargos.jurosCentavos.toString(),
      total_devido_centavos: encargos.totalDevidoCentavos.toString(),
    };
  }
}
