import { Inject, Injectable } from "@nestjs/common";
import { type BaixarCobrancaInput, DominioErro } from "@pinciara/shared";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { type AtorAuditoria, AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";
import { calcularEncargos } from "../encargos.js";
import { RazaoService } from "../razao/razao.service.js";

export interface BaixaDto {
  id: number;
  cobranca_id: number;
  data_pagamento: string;
  forma: string;
  valor_nominal_centavos: string;
  multa_centavos: string;
  juros_centavos: string;
  total_devido_centavos: string;
  valor_pago_centavos: string;
  excedente_centavos: string;
  status: string;
  origem: string;
  motivo_estorno: string | null;
  estornado_em: string | null;
  estornado_por: number | null;
  observacoes: string | null;
  registrado_por: number | null;
  criado_em: string;
}

@Injectable()
export class BaixasService {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados>,
    @Inject(RazaoService) private readonly razaoService: RazaoService,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  async registrarBaixa(
    cobrancaId: number,
    dados: BaixarCobrancaInput,
    ator: AtorAuditoria,
    origem: "manual" | "conciliacao" = "manual",
  ): Promise<BaixaDto> {
    const valorPago = BigInt(dados.valor_pago_centavos);

    return this.db.transaction().execute(async (tx) => {
      const cobranca = await tx
        .selectFrom("cobrancas")
        .selectAll()
        .where("id", "=", cobrancaId)
        .forUpdate()
        .executeTakeFirst();

      if (!cobranca) {
        throw new DominioErro("NAO_ENCONTRADO", "Cobrança não encontrada");
      }

      if (cobranca.status === "paga") {
        throw new DominioErro("REGRA_NEGOCIO", "Cobrança já foi paga", {
          detalhes: { subcodigo: "COBRANCA_JA_PAGA" },
        });
      }

      if (cobranca.status === "cancelada") {
        throw new DominioErro("REGRA_NEGOCIO", "Cobrança cancelada não pode receber baixa");
      }

      const valorNominal = BigInt(cobranca.valor_nominal_centavos);
      const encargos = calcularEncargos({
        valorNominalCentavos: valorNominal,
        vencimentoEfetivoIso: cobranca.vencimento_efetivo,
        dataPagamentoIso: dados.data_pagamento,
      });

      if (valorPago < encargos.totalDevidoCentavos) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "PAGAMENTO_INSUFICIENTE: valor pago abaixo do total devido com encargos",
          {
            detalhes: {
              subcodigo: "PAGAMENTO_INSUFICIENTE",
              valor_nominal_centavos: valorNominal.toString(),
              multa_centavos: encargos.multaCentavos.toString(),
              juros_centavos: encargos.jurosCentavos.toString(),
              total_devido_centavos: encargos.totalDevidoCentavos.toString(),
              valor_pago_centavos: valorPago.toString(),
            },
          },
        );
      }

      const excedente = valorPago - encargos.totalDevidoCentavos;

      const baixa = await tx
        .insertInto("baixas")
        .values({
          cobranca_id: cobranca.id,
          data_pagamento: dados.data_pagamento,
          forma: dados.forma,
          valor_nominal_centavos: valorNominal.toString(),
          multa_centavos: encargos.multaCentavos.toString(),
          juros_centavos: encargos.jurosCentavos.toString(),
          total_devido_centavos: encargos.totalDevidoCentavos.toString(),
          valor_pago_centavos: valorPago.toString(),
          excedente_centavos: excedente.toString(),
          status: "ativa",
          origem,
          observacoes: dados.observacoes ?? null,
          registrado_por: ator.usuarioId ?? null,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      // Excedente gera crédito vinculado ao contrato (C2); nunca entra no repasse.
      if (excedente > 0n) {
        await tx
          .insertInto("creditos_contrato")
          .values({
            contrato_id: cobranca.contrato_id,
            baixa_origem_id: baixa.id,
            valor_centavos: excedente.toString(),
            saldo_centavos: excedente.toString(),
            status: "disponivel",
          })
          .execute();
      }

      await tx
        .updateTable("cobrancas")
        .set({
          status: "paga",
          versao: sql<number>`versao + 1`,
        })
        .where("id", "=", cobranca.id)
        .execute();

      await this.razaoService.registrar(tx, {
        data: dados.data_pagamento,
        competencia: cobranca.competencia,
        tipo: "recebimento_aluguel",
        categoria: "aluguel",
        valor_centavos: valorPago,
        referencia_tipo: "baixa",
        referencia_id: BigInt(baixa.id),
        descricao: `Recebimento cobrança #${cobranca.id} (${cobranca.competencia})`,
      });

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId,
        ip: ator.ip,
        acao: "criar",
        entidade: "baixa",
        entidadeId: baixa.id,
        depois: {
          cobranca_id: cobranca.id,
          data_pagamento: dados.data_pagamento,
          forma: dados.forma,
          valor_pago_centavos: valorPago.toString(),
          excedente_centavos: excedente.toString(),
        },
      });

      return {
        id: baixa.id,
        cobranca_id: baixa.cobranca_id,
        data_pagamento: baixa.data_pagamento,
        forma: baixa.forma,
        valor_nominal_centavos: baixa.valor_nominal_centavos.toString(),
        multa_centavos: baixa.multa_centavos.toString(),
        juros_centavos: baixa.juros_centavos.toString(),
        total_devido_centavos: baixa.total_devido_centavos.toString(),
        valor_pago_centavos: baixa.valor_pago_centavos.toString(),
        excedente_centavos: baixa.excedente_centavos.toString(),
        status: baixa.status,
        origem: baixa.origem,
        motivo_estorno: baixa.motivo_estorno,
        estornado_em: baixa.estornado_em ? baixa.estornado_em.toISOString() : null,
        estornado_por: baixa.estornado_por,
        observacoes: baixa.observacoes,
        registrado_por: baixa.registrado_por,
        criado_em: baixa.criado_em.toISOString(),
      };
    });
  }
}
