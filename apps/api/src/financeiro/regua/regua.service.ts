import { Inject, Injectable } from "@nestjs/common";
import {
  dataHojeSaoPaulo,
  diferencaDias,
  type EtapaRegua,
  type ExecutarReguaInput,
  FAIXAS_AGING,
  type FaixaAging,
  type FiltroReguaInput,
  formatarReais,
} from "@pinciara/shared";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { type AtorAuditoria, AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import { calcularEncargos } from "../encargos.js";

function classificarFaixaAging(diasAtraso: number): FaixaAging {
  if (diasAtraso <= 5) return "1-5";
  if (diasAtraso <= 15) return "6-15";
  if (diasAtraso <= 30) return "16-30";
  if (diasAtraso <= 60) return "31-60";
  if (diasAtraso <= 120) return "61-120";
  return "121+";
}

function determinarEtapaRegua(diasParaVencimento: number): EtapaRegua | null {
  if (diasParaVencimento >= 1 && diasParaVencimento <= 5) {
    return "D-5";
  }
  if (diasParaVencimento === 0) {
    return "D0";
  }
  const atraso = -diasParaVencimento;
  if (atraso >= 3 && atraso < 10) {
    return "D+3";
  }
  if (atraso >= 10) {
    return "D+10";
  }
  return null;
}

function montarTextoSimulado(params: {
  etapa: EtapaRegua;
  contratoCodigo: string;
  competencia: string;
  vencimentoEfetivo: string;
  valorCentavos: bigint;
}): string {
  const valorFmt = formatarReais(params.valorCentavos);
  switch (params.etapa) {
    case "D-5":
      return `[SIMULADO D-5] Lembrete: cobrança do contrato ${params.contratoCodigo} (${params.competencia}) no valor de ${valorFmt} vence em ${params.vencimentoEfetivo}.`;
    case "D0":
      return `[SIMULADO D0] Vence hoje (${params.vencimentoEfetivo}) a cobrança do contrato ${params.contratoCodigo} (${params.competencia}) no valor de ${valorFmt}.`;
    case "D+3":
      return `[SIMULADO D+3] Aviso de atraso (3+ dias): cobrança do contrato ${params.contratoCodigo} (${params.competencia}) vencida em ${params.vencimentoEfetivo} (${valorFmt} + encargos).`;
    case "D+10":
      return `[SIMULADO D+10] Cobrança em atraso (10+ dias): contrato ${params.contratoCodigo} (${params.competencia}) vencida em ${params.vencimentoEfetivo} (${valorFmt} + encargos).`;
  }
}

@Injectable()
export class ReguaService {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados>,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  async obterInadimplencia(dataReferencia?: string) {
    const dataRef = dataReferencia ?? dataHojeSaoPaulo(this.relogio.agora());

    const rows = await this.db
      .selectFrom("cobrancas as cb")
      .innerJoin("contratos as c", "c.id", "cb.contrato_id")
      .innerJoin("imoveis as i", "i.id", "c.imovel_id")
      .select([
        "cb.id as cobranca_id",
        "cb.contrato_id",
        "c.codigo as contrato_codigo",
        "i.id as imovel_id",
        "i.codigo as imovel_codigo",
        "cb.competencia",
        "cb.vencimento_efetivo",
        "cb.valor_nominal_centavos",
        "cb.status",
      ])
      .where("cb.status", "in", ["aberta", "atrasada"])
      .where("cb.vencimento_efetivo", "<", dataRef)
      .orderBy("cb.vencimento_efetivo", "asc")
      .execute();

    const acumuladores = new Map<
      FaixaAging,
      { quantidade: number; nominal: bigint; atualizado: bigint }
    >();
    for (const f of FAIXAS_AGING) {
      acumuladores.set(f, { quantidade: 0, nominal: 0n, atualizado: 0n });
    }

    let totalNominal = 0n;
    let totalAtualizado = 0n;

    const itens = rows.map((row) => {
      const nominal = BigInt(row.valor_nominal_centavos);
      const encargos = calcularEncargos({
        valorNominalCentavos: nominal,
        vencimentoEfetivoIso: row.vencimento_efetivo,
        dataPagamentoIso: dataRef,
      });
      const faixa = classificarFaixaAging(encargos.diasAtraso);
      const acc = acumuladores.get(faixa);
      if (acc) {
        acc.quantidade += 1;
        acc.nominal += nominal;
        acc.atualizado += encargos.totalDevidoCentavos;
      }
      totalNominal += nominal;
      totalAtualizado += encargos.totalDevidoCentavos;

      return {
        cobranca_id: row.cobranca_id,
        contrato_id: row.contrato_id,
        contrato_codigo: row.contrato_codigo,
        imovel_id: row.imovel_id,
        imovel_codigo: row.imovel_codigo,
        competencia: row.competencia,
        vencimento_efetivo: row.vencimento_efetivo,
        dias_atraso: encargos.diasAtraso,
        faixa,
        valor_nominal_centavos: nominal.toString(),
        multa_centavos: encargos.multaCentavos.toString(),
        juros_centavos: encargos.jurosCentavos.toString(),
        total_atualizado_centavos: encargos.totalDevidoCentavos.toString(),
      };
    });

    const faixas = FAIXAS_AGING.map((f) => {
      const acc = acumuladores.get(f) ?? { quantidade: 0, nominal: 0n, atualizado: 0n };
      return {
        faixa: f,
        quantidade: acc.quantidade,
        valor_nominal_centavos: acc.nominal.toString(),
        total_com_encargos_centavos: acc.atualizado.toString(),
      };
    });

    return {
      data_referencia: dataRef,
      total_inadimplentes: itens.length,
      valor_total_nominal_centavos: totalNominal.toString(),
      valor_total_atualizado_centavos: totalAtualizado.toString(),
      faixas,
      itens,
    };
  }

  async executarRegua(dados: ExecutarReguaInput, ator: AtorAuditoria) {
    const dataRef = dados.data_referencia ?? dataHojeSaoPaulo(this.relogio.agora());

    return this.db.transaction().execute(async (tx) => {
      let q = tx
        .selectFrom("cobrancas as cb")
        .innerJoin("contratos as c", "c.id", "cb.contrato_id")
        .select([
          "cb.id",
          "cb.competencia",
          "cb.vencimento_efetivo",
          "cb.valor_nominal_centavos",
          "c.codigo as contrato_codigo",
        ])
        .where("cb.status", "in", ["aberta", "atrasada"]);

      if (dados.competencia) {
        q = q.where("cb.competencia", "=", dados.competencia);
      }

      const candidatas = await q.orderBy("cb.id", "asc").execute();
      let geradas = 0;

      for (const cb of candidatas) {
        const diasParaVenc = diferencaDias(dataRef, cb.vencimento_efetivo);
        const etapa = determinarEtapaRegua(diasParaVenc);
        if (!etapa) {
          continue;
        }

        const texto = montarTextoSimulado({
          etapa,
          contratoCodigo: cb.contrato_codigo,
          competencia: cb.competencia,
          vencimentoEfetivo: cb.vencimento_efetivo,
          valorCentavos: BigInt(cb.valor_nominal_centavos),
        });

        const inserted = await sql<{ id: number }>`
          INSERT INTO public.regua_notificacoes (cobranca_id, etapa, status, enviado_realmente, texto)
          VALUES (${cb.id}, ${etapa}, 'simulado', false, ${texto})
          ON CONFLICT (cobranca_id, etapa) DO NOTHING
          RETURNING id
        `.execute(tx);

        if (inserted.rows.length > 0) {
          geradas += 1;
        }
      }

      if (geradas > 0) {
        await this.auditoria.registrar(tx, {
          usuarioId: ator.usuarioId,
          ip: ator.ip,
          acao: "criar",
          entidade: "regua_execucao",
          entidadeId: dataRef,
          depois: {
            data_referencia: dataRef,
            competencia: dados.competencia ?? null,
            geradas,
            enviado_realmente: false,
          },
        });
      }

      return {
        data_referencia: dataRef,
        geradas,
        status: "simulado" as const,
      };
    });
  }

  async listarSimulacoes(filtros: FiltroReguaInput) {
    const aplicar = <T extends ReturnType<typeof this.db.selectFrom<"regua_notificacoes as rn">>>(
      qb: T,
    ) => {
      let q = qb.innerJoin("cobrancas as cb", "cb.id", "rn.cobranca_id");
      if (filtros.etapa) {
        q = q.where("rn.etapa", "=", filtros.etapa);
      }
      if (filtros.cobrancaId !== undefined) {
        q = q.where("rn.cobranca_id", "=", filtros.cobrancaId);
      }
      return q;
    };

    const [contagem, rows] = await Promise.all([
      aplicar(this.db.selectFrom("regua_notificacoes as rn"))
        .select(sql<number>`count(*)::int`.as("total"))
        .executeTakeFirst(),
      aplicar(this.db.selectFrom("regua_notificacoes as rn"))
        .select([
          "rn.id",
          "rn.cobranca_id",
          "cb.competencia",
          "cb.vencimento_efetivo",
          "rn.etapa",
          "rn.status",
          "rn.enviado_realmente",
          "rn.texto",
          "rn.gerado_em",
        ])
        .orderBy("rn.gerado_em", "desc")
        .orderBy("rn.id", "desc")
        .limit(filtros.limite)
        .offset((filtros.pagina - 1) * filtros.limite)
        .execute(),
    ]);

    return {
      dados: rows.map((r) => ({
        ...r,
        gerado_em: r.gerado_em.toISOString(),
      })),
      pagina: filtros.pagina,
      limite: filtros.limite,
      total: contagem?.total ?? 0,
    };
  }
}
