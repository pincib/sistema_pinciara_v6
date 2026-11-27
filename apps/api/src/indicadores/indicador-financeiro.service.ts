import { Inject, Injectable } from "@nestjs/common";
import { DominioErro } from "@pinciara/shared";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";
import { calcularPontosBase, type JanelaPeriodo, type PeriodoResolvido } from "./periodo.helper.js";

export interface TotaisFinanceiroIndicador {
  previsto_centavos: string;
  recebido_centavos: string;
  atrasado_centavos: string;
  despesas_centavos: string;
  repasses_pendentes_centavos: string;
  saldo_razao_centavos: string;
  cobrancas_total: number;
  cobrancas_pagas: number;
  cobrancas_no_prazo: number;
  cobrancas_atrasadas: number;
  inadimplencia_pb: number;
  adimplencia_pb: number;
  pontualidade_pb: number;
}

@Injectable()
export class IndicadorFinanceiroService {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  private exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new DominioErro("ERRO_INTERNO", "Banco de dados indisponível");
    }
    return this.db;
  }

  private async calcularJanela(janela: JanelaPeriodo) {
    const db = this.exigirBanco();

    const [cobResumo, baixasResumo, despResumo, repResumo, razaoResumo, porComp] =
      await Promise.all([
        sql<{
          previsto_centavos: string;
          atrasado_centavos: string;
          cobrancas_total: number;
          cobrancas_pagas: number;
          cobrancas_no_prazo: number;
          cobrancas_atrasadas: number;
        }>`
        SELECT
          coalesce(sum(c.valor_nominal_centavos) FILTER (WHERE c.status <> 'cancelada'), 0)::text AS previsto_centavos,
          coalesce(sum(c.valor_nominal_centavos) FILTER (WHERE c.status = 'atrasada'), 0)::text AS atrasado_centavos,
          count(*) FILTER (WHERE c.status <> 'cancelada')::int AS cobrancas_total,
          count(*) FILTER (WHERE c.status = 'paga')::int AS cobrancas_pagas,
          count(*) FILTER (
            WHERE c.status = 'paga' AND EXISTS (
              SELECT 1 FROM public.baixas b
              WHERE b.cobranca_id = c.id
                AND b.estornado_em IS NULL
                AND b.data_pagamento <= c.vencimento_efetivo
            )
          )::int AS cobrancas_no_prazo,
          count(*) FILTER (WHERE c.status = 'atrasada')::int AS cobrancas_atrasadas
        FROM public.cobrancas c
        WHERE c.vencimento_efetivo >= ${janela.inicio}
          AND c.vencimento_efetivo <= ${janela.fim}
      `.execute(db),

        sql<{ recebido_centavos: string }>`
        SELECT coalesce(sum(valor_pago_centavos), 0)::text AS recebido_centavos
        FROM public.baixas
        WHERE estornado_em IS NULL
          AND data_pagamento >= ${janela.inicio}
          AND data_pagamento <= ${janela.fim}
      `.execute(db),

        sql<{ despesas_centavos: string }>`
        SELECT coalesce(sum(valor_centavos), 0)::text AS despesas_centavos
        FROM public.despesas
        WHERE status <> 'cancelada'
          AND vencimento >= ${janela.inicio}
          AND vencimento <= ${janela.fim}
      `.execute(db),

        sql<{ repasses_pendentes_centavos: string }>`
        SELECT coalesce(sum(valor_liquido_centavos), 0)::text AS repasses_pendentes_centavos
        FROM public.repasses
        WHERE status = 'pendente'
      `.execute(db),

        sql<{ saldo_razao_centavos: string }>`
        SELECT coalesce(
          sum(
            CASE
              WHEN tipo IN ('entrada_baixa', 'receita', 'credito') THEN valor_centavos
              ELSE -valor_centavos
            END
          ),
          0
        )::text AS saldo_razao_centavos
        FROM public.razao
        WHERE data >= ${janela.inicio}
          AND data <= ${janela.fim}
      `.execute(db),

        sql<{
          competencia: string;
          previsto_centavos: string;
          atrasado_centavos: string;
        }>`
        SELECT
          to_char(c.vencimento_efetivo, 'YYYY-MM') AS competencia,
          coalesce(sum(c.valor_nominal_centavos) FILTER (WHERE c.status <> 'cancelada'), 0)::text AS previsto_centavos,
          coalesce(sum(c.valor_nominal_centavos) FILTER (WHERE c.status = 'atrasada'), 0)::text AS atrasado_centavos
        FROM public.cobrancas c
        WHERE c.vencimento_efetivo >= ${janela.inicio}
          AND c.vencimento_efetivo <= ${janela.fim}
        GROUP BY to_char(c.vencimento_efetivo, 'YYYY-MM')
        ORDER BY competencia ASC
      `.execute(db),
      ]);

    const cob = cobResumo.rows[0];
    const previsto = BigInt(cob?.previsto_centavos ?? "0");
    const atrasado = BigInt(cob?.atrasado_centavos ?? "0");
    const cobTotal = cob?.cobrancas_total ?? 0;
    const cobNoPrazo = cob?.cobrancas_no_prazo ?? 0;
    const inadimplenciaPb = calcularPontosBase(atrasado, previsto);
    const adimplenciaPb = previsto > 0n ? 10000 - inadimplenciaPb : 0;
    const pontualidadePb = calcularPontosBase(BigInt(cobNoPrazo), BigInt(cobTotal));

    const total: TotaisFinanceiroIndicador = {
      previsto_centavos: previsto.toString(),
      recebido_centavos: baixasResumo.rows[0]?.recebido_centavos ?? "0",
      atrasado_centavos: atrasado.toString(),
      despesas_centavos: despResumo.rows[0]?.despesas_centavos ?? "0",
      repasses_pendentes_centavos: repResumo.rows[0]?.repasses_pendentes_centavos ?? "0",
      saldo_razao_centavos: razaoResumo.rows[0]?.saldo_razao_centavos ?? "0",
      cobrancas_total: cobTotal,
      cobrancas_pagas: cob?.cobrancas_pagas ?? 0,
      cobrancas_no_prazo: cobNoPrazo,
      cobrancas_atrasadas: cob?.cobrancas_atrasadas ?? 0,
      inadimplencia_pb: inadimplenciaPb,
      adimplencia_pb: adimplenciaPb,
      pontualidade_pb: pontualidadePb,
    };

    const porCompMap = new Map(porComp.rows.map((r) => [r.competencia, r]));
    const categorias = janela.competencias;
    const series = [
      {
        nome: "Previsto (centavos)",
        dados: categorias.map((c) => porCompMap.get(c)?.previsto_centavos ?? "0"),
      },
      {
        nome: "Atrasado (centavos)",
        dados: categorias.map((c) => porCompMap.get(c)?.atrasado_centavos ?? "0"),
      },
    ];

    return { total, categorias, series };
  }

  async calcular(periodo: PeriodoResolvido, comparar = false) {
    const atual = await this.calcularJanela(periodo);
    const comparacao = comparar ? await this.calcularJanela(periodo.anterior) : undefined;
    return {
      series: atual.series,
      categorias: atual.categorias,
      total: atual.total,
      periodo: {
        tipo: periodo.tipo,
        inicio: periodo.inicio,
        fim: periodo.fim,
      },
      ...(comparacao ? { comparacao: { total: comparacao.total, periodo: periodo.anterior } } : {}),
    };
  }
}
