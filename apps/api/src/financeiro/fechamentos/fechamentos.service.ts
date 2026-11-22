import { Inject, Injectable } from "@nestjs/common";
import {
  compararCompetencia,
  DominioErro,
  dataHojeSaoPaulo,
  extrairCompetencia,
  ultimoDiaDoMes,
} from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { type AtorAuditoria, AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import { verificarCadeiaRazao } from "../razao/razao.hash.js";
import { RazaoService } from "../razao/razao.service.js";

export interface PendenciaFechamentoItem {
  codigo: string;
  mensagem: string;
  quantidade?: number;
}

export interface SimulacaoFechamentoDto {
  competencia: string;
  status_fechamento: string;
  pode_fechar: boolean;
  bloqueios: PendenciaFechamentoItem[];
  avisos: PendenciaFechamentoItem[];
  resumo: {
    total_cobrancas: number;
    cobrancas_pagas: number;
    cobrancas_abertas: number;
    repasses_total: number;
    repasses_transferidos: number;
    despesas_abertas: number;
    lancamentos_razao: number;
  };
}

@Injectable()
export class FechamentosService {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados>,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
    @Inject(RazaoService) private readonly razaoService: RazaoService,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  private async montarSimulacao(
    conn: Kysely<BancoDados> | Transaction<BancoDados>,
    competencia: string,
  ): Promise<SimulacaoFechamentoDto> {
    const hojeIso = dataHojeSaoPaulo(this.relogio.agora());
    const compAtual = extrairCompetencia(hojeIso);

    const registroAtual = await conn
      .selectFrom("fechamentos_mes")
      .select("status")
      .where("competencia", "=", competencia)
      .executeTakeFirst();
    const statusAtual = registroAtual?.status ?? "aberto";

    const cobrancasRes = await conn
      .selectFrom("cobrancas")
      .select(["id", "status"])
      .where("competencia", "=", competencia)
      .execute();

    const totalCobrancas = cobrancasRes.length;
    const cobrancasPagas = cobrancasRes.filter((c) => c.status === "paga");
    const cobrancasAbertas = cobrancasRes.filter(
      (c) => c.status === "aberta" || c.status === "atrasada",
    );

    const pagasSemRepasse = await sql<{ id: number }>`
      SELECT cb.id
      FROM public.cobrancas cb
      WHERE cb.competencia = ${competencia}
        AND cb.status = 'paga'
        AND NOT EXISTS (
          SELECT 1 FROM public.repasses r
          WHERE r.cobranca_id = cb.id AND r.status <> 'cancelado'
        )
    `.execute(conn);

    const repassesStats = await sql<{
      total: number;
      transferidos: number;
      nao_transferidos: number;
    }>`
      SELECT
        count(*) FILTER (WHERE r.status <> 'cancelado')::int AS total,
        count(*) FILTER (WHERE r.status = 'transferido')::int AS transferidos,
        count(*) FILTER (WHERE r.status IN ('previsto', 'autorizado'))::int AS nao_transferidos
      FROM public.repasses r
      JOIN public.cobrancas cb ON cb.id = r.cobranca_id
      WHERE cb.competencia = ${competencia}
    `.execute(conn);

    const despesasAbertasRes = await conn
      .selectFrom("despesas")
      .select(sql<number>`count(*)::int`.as("total"))
      .where("competencia", "=", competencia)
      .where("status", "=", "aberta")
      .executeTakeFirst();

    const razaoRes = await conn
      .selectFrom("razao")
      .select(sql<number>`count(*)::int`.as("total"))
      .where("competencia", "=", competencia)
      .executeTakeFirst();

    const [anoStr, mesStr] = competencia.split("-");
    const anoNum = Number.parseInt(anoStr ?? "0", 10);
    const mesNum = Number.parseInt(mesStr ?? "1", 10);
    const primeiroDiaComp = `${competencia}-01`;
    const ultimoDiaComp = `${competencia}-${String(ultimoDiaDoMes(anoNum, mesNum)).padStart(2, "0")}`;

    const repassesVencidosRes = await sql<{ total: number }>`
      SELECT count(*)::int AS total
      FROM public.repasses r
      JOIN public.cobrancas cb ON cb.id = r.cobranca_id
      WHERE cb.competencia = ${competencia}
        AND r.status IN ('previsto', 'autorizado')
        AND r.previsto_para < ${hojeIso}::date
    `.execute(conn);

    const contratosSemCobrancaRes = await sql<{ total: number }>`
      SELECT count(*)::int AS total
      FROM public.contratos ct
      WHERE ct.status = 'ativo'
        AND ct.deletado_em IS NULL
        AND ct.inicio <= ${ultimoDiaComp}::date
        AND (ct.fim IS NULL OR ct.fim >= ${primeiroDiaComp}::date)
        AND NOT EXISTS (
          SELECT 1 FROM public.cobrancas cb
          WHERE cb.contrato_id = ct.id AND cb.competencia = ${competencia}
        )
    `.execute(conn);

    const cobrancasContratoEncerradoRes = await sql<{ total: number }>`
      SELECT count(*)::int AS total
      FROM public.cobrancas cb
      JOIN public.contratos ct ON ct.id = cb.contrato_id
      WHERE cb.competencia = ${competencia}
        AND cb.status IN ('aberta', 'atrasada')
        AND ct.status IN ('encerrado', 'rescindido')
    `.execute(conn);

    const somaBaixasRes = await sql<{ total: bigint }>`
      SELECT coalesce(sum(b.valor_pago_centavos), 0)::bigint AS total
      FROM public.baixas b
      JOIN public.cobrancas cb ON cb.id = b.cobranca_id
      WHERE cb.competencia = ${competencia}
        AND b.status = 'ativa'
    `.execute(conn);

    const somaRazaoBaixasRes = await sql<{ total: bigint }>`
      SELECT coalesce(sum(r.valor_centavos), 0)::bigint AS total
      FROM public.razao r
      WHERE r.competencia = ${competencia}
        AND r.referencia_tipo = 'baixa'
    `.execute(conn);

    const bloqueios: PendenciaFechamentoItem[] = [];
    const avisos: PendenciaFechamentoItem[] = [];

    if (compararCompetencia(competencia, compAtual) > 0) {
      bloqueios.push({
        codigo: "COMPETENCIA_FUTURA",
        mensagem: `Não é permitido fechar a competência futura ${competencia} (atual: ${compAtual})`,
      });
    }

    if (pagasSemRepasse.rows.length > 0) {
      bloqueios.push({
        codigo: "COBRANCA_PAGA_SEM_REPASSE",
        mensagem: `Existem ${pagasSemRepasse.rows.length} cobrança(s) paga(s) sem repasse gerado`,
        quantidade: pagasSemRepasse.rows.length,
      });
    }

    const repassesVencidos = repassesVencidosRes.rows[0]?.total ?? 0;
    if (repassesVencidos > 0) {
      bloqueios.push({
        codigo: "REPASSE_VENCIDO_PENDENTE",
        mensagem: `Existem ${repassesVencidos} repasse(s) com previsão vencida ainda pendente(s)`,
        quantidade: repassesVencidos,
      });
    }

    const contratosSemCobranca = contratosSemCobrancaRes.rows[0]?.total ?? 0;
    if (contratosSemCobranca > 0) {
      bloqueios.push({
        codigo: "CONTRATO_ATIVO_SEM_COBRANCA",
        mensagem: `Existem ${contratosSemCobranca} contrato(s) ativo(s) sem cobrança gerada na competência`,
        quantidade: contratosSemCobranca,
      });
    }

    const cobrancasContratoEncerrado = cobrancasContratoEncerradoRes.rows[0]?.total ?? 0;
    if (cobrancasContratoEncerrado > 0) {
      bloqueios.push({
        codigo: "COBRANCA_ABERTA_CONTRATO_ENCERRADO",
        mensagem: `Existem ${cobrancasContratoEncerrado} cobrança(s) aberta(s) de contrato encerrado/rescindido`,
        quantidade: cobrancasContratoEncerrado,
      });
    }

    const verifRazao = await verificarCadeiaRazao(conn as Kysely<BancoDados>);
    const somaBaixas = BigInt(somaBaixasRes.rows[0]?.total ?? 0);
    const somaRazaoBaixas = BigInt(somaRazaoBaixasRes.rows[0]?.total ?? 0);
    if (!verifRazao.integra) {
      bloqueios.push({
        codigo: "RAZAO_INCONSISTENTE",
        mensagem: verifRazao.motivo ?? "Falha de integridade na cadeia do razão",
      });
    } else if (somaRazaoBaixas !== somaBaixas) {
      bloqueios.push({
        codigo: "RAZAO_INCONSISTENTE",
        mensagem: `Razão (${somaRazaoBaixas}) diverge da soma das baixas liquidadas (${somaBaixas})`,
      });
    }

    if (cobrancasAbertas.length > 0) {
      avisos.push({
        codigo: "COBRANCAS_EM_ABERTO",
        mensagem: `${cobrancasAbertas.length} cobrança(s) ainda aberta(s)/atrasada(s) na competência`,
        quantidade: cobrancasAbertas.length,
      });
    }

    const naoTransferidos = repassesStats.rows[0]?.nao_transferidos ?? 0;
    if (naoTransferidos > 0) {
      avisos.push({
        codigo: "REPASSES_NAO_TRANSFERIDOS",
        mensagem: `${naoTransferidos} repasse(s) ainda previsto(s)/autorizado(s) na competência`,
        quantidade: naoTransferidos,
      });
    }

    const despesasAbertas = despesasAbertasRes?.total ?? 0;
    if (despesasAbertas > 0) {
      avisos.push({
        codigo: "DESPESAS_EM_ABERTO",
        mensagem: `${despesasAbertas} despesa(s) em aberto na competência`,
        quantidade: despesasAbertas,
      });
    }

    return {
      competencia,
      status_fechamento: statusAtual,
      pode_fechar: bloqueios.length === 0 && statusAtual !== "fechado",
      bloqueios,
      avisos,
      resumo: {
        total_cobrancas: totalCobrancas,
        cobrancas_pagas: cobrancasPagas.length,
        cobrancas_abertas: cobrancasAbertas.length,
        repasses_total: repassesStats.rows[0]?.total ?? 0,
        repasses_transferidos: repassesStats.rows[0]?.transferidos ?? 0,
        despesas_abertas: despesasAbertas,
        lancamentos_razao: razaoRes?.total ?? 0,
      },
    };
  }

  async listar() {
    const rows = await this.db
      .selectFrom("fechamentos_mes")
      .selectAll()
      .orderBy("competencia", "desc")
      .execute();
    return {
      dados: rows.map((r) => ({
        competencia: r.competencia,
        status: r.status,
        fechado_por: r.fechado_por,
        fechado_em: r.fechado_em ? r.fechado_em.toISOString() : null,
        reaberto_por: r.reaberto_por,
        reaberto_em: r.reaberto_em ? r.reaberto_em.toISOString() : null,
        motivo_reabertura: r.motivo_reabertura,
        simulacao: r.simulacao,
      })),
    };
  }

  async simular(competencia: string): Promise<SimulacaoFechamentoDto> {
    return this.montarSimulacao(this.db, competencia);
  }

  async fechar(competencia: string, ator: AtorAuditoria, justificativa?: string) {
    return this.db.transaction().execute(async (tx) => {
      await sql`
        INSERT INTO public.fechamentos_mes (competencia, status)
        VALUES (${competencia}, 'aberto')
        ON CONFLICT (competencia) DO NOTHING
      `.execute(tx);

      const registro = await tx
        .selectFrom("fechamentos_mes")
        .selectAll()
        .where("competencia", "=", competencia)
        .forUpdate()
        .executeTakeFirstOrThrow();

      if (registro.status === "fechado") {
        throw new DominioErro("REGRA_NEGOCIO", `Competência ${competencia} já está fechada`);
      }

      const simulacao = await this.montarSimulacao(tx, competencia);
      if (simulacao.bloqueios.length > 0) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          simulacao.bloqueios[0]?.mensagem ?? "Fechamento bloqueado por pendências críticas",
          { detalhes: { bloqueios: simulacao.bloqueios, avisos: simulacao.avisos } },
        );
      }

      const justificativaLimpa = justificativa?.trim() ?? "";
      if (simulacao.avisos.length > 0 && justificativaLimpa.length < 5) {
        throw new DominioErro(
          "VALIDACAO",
          "Justificativa obrigatória (mínimo 5 caracteres) para fechar competência com avisos pendentes",
          { detalhes: { avisos: simulacao.avisos } },
        );
      }

      const agora = this.relogio.agora();
      const atualizado = await tx
        .updateTable("fechamentos_mes")
        .set({
          status: "fechado",
          fechado_por: ator.usuarioId ?? null,
          fechado_em: agora,
          simulacao: JSON.stringify(
            justificativaLimpa ? { ...simulacao, justificativa: justificativaLimpa } : simulacao,
          ),
          atualizado_em: agora,
        })
        .where("competencia", "=", competencia)
        .returningAll()
        .executeTakeFirstOrThrow();

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId,
        ip: ator.ip,
        acao: "fechar_mes",
        entidade: "fechamento_mes",
        entidadeId: competencia,
        antes: { status: registro.status },
        depois: {
          status: "fechado",
          resumo: simulacao.resumo,
          ...(justificativaLimpa ? { justificativa: justificativaLimpa } : {}),
        },
      });

      return {
        competencia: atualizado.competencia,
        status: atualizado.status,
        fechado_em: atualizado.fechado_em ? atualizado.fechado_em.toISOString() : null,
        fechado_por: atualizado.fechado_por,
        simulacao,
      };
    });
  }

  async reabrir(competencia: string, motivo: string, ator: AtorAuditoria) {
    return this.db.transaction().execute(async (tx) => {
      const registro = await tx
        .selectFrom("fechamentos_mes")
        .selectAll()
        .where("competencia", "=", competencia)
        .forUpdate()
        .executeTakeFirst();

      if (registro?.status !== "fechado") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Competência ${competencia} não está fechada para reabertura`,
        );
      }

      const agora = this.relogio.agora();
      const hoje = dataHojeSaoPaulo(agora);

      const atualizado = await tx
        .updateTable("fechamentos_mes")
        .set({
          status: "reaberto",
          reaberto_por: ator.usuarioId ?? null,
          reaberto_em: agora,
          motivo_reabertura: motivo,
          atualizado_em: agora,
        })
        .where("competencia", "=", competencia)
        .returningAll()
        .executeTakeFirstOrThrow();

      await this.razaoService.registrar(tx, {
        data: hoje,
        competencia,
        tipo: "ajuste",
        categoria: "reabertura_mes",
        valor_centavos: 0n,
        referencia_tipo: "fechamento_mes",
        referencia_id: null,
        descricao: `Reabertura competência ${competencia}: ${motivo}`,
      });

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId,
        ip: ator.ip,
        acao: "reabrir_mes",
        entidade: "fechamento_mes",
        entidadeId: competencia,
        antes: { status: "fechado" },
        depois: { status: "reaberto", motivo_reabertura: motivo },
      });

      return {
        competencia: atualizado.competencia,
        status: atualizado.status,
        reaberto_em: atualizado.reaberto_em ? atualizado.reaberto_em.toISOString() : null,
        reaberto_por: atualizado.reaberto_por,
        motivo_reabertura: atualizado.motivo_reabertura,
      };
    });
  }
}
