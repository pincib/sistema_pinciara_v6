import { Inject, Injectable } from "@nestjs/common";
import { DominioErro, ETAPAS_FUNIL } from "@pinciara/shared";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";
import { calcularPontosBase, type JanelaPeriodo, type PeriodoResolvido } from "./periodo.helper.js";

export interface TotaisComercialIndicador {
  leads_total: number;
  leads_ativos: number;
  leads_ganhos: number;
  leads_perdidos: number;
  sla_cumprido: number;
  sla_estourado: number;
  followups_pendentes: number;
  taxa_conversao_pb: number;
  sla_cumprido_pb: number;
}

@Injectable()
export class IndicadorComercialService {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  private exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new DominioErro("ERRO_INTERNO", "Banco de dados indisponível");
    }
    return this.db;
  }

  private async calcularJanela(janela: JanelaPeriodo, corretorId?: number | null) {
    const db = this.exigirBanco();
    const inicioTs = new Date(`${janela.inicio}T00:00:00.000-03:00`);
    const fimTs = new Date(`${janela.fim}T23:59:59.999-03:00`);

    let qEtapas = db
      .selectFrom("leads as l")
      .innerJoin("pessoa_corretor as pc", "pc.pessoa_id", "l.corretor_id")
      .innerJoin("pessoas as p", "p.id", "pc.pessoa_id")
      .select(["l.etapa", sql<number>`count(*)::int`.as("qtd")])
      .where("l.tipo_registro", "=", "lead")
      .where("l.deletado_em", "is", null)
      .where("p.pendente", "=", false)
      .where("p.deletado_em", "is", null)
      .where("l.criado_em", ">=", inicioTs)
      .where("l.criado_em", "<=", fimTs);

    let qSla = db
      .selectFrom("leads as l")
      .innerJoin("pessoa_corretor as pc", "pc.pessoa_id", "l.corretor_id")
      .innerJoin("pessoas as p", "p.id", "pc.pessoa_id")
      .select([
        sql<number>`count(*) FILTER (WHERE l.status_sla = 'cumprido')::int`.as("cumprido"),
        sql<number>`count(*) FILTER (WHERE l.status_sla = 'estourado')::int`.as("estourado"),
        sql<number>`count(*)::int`.as("total"),
      ])
      .where("l.tipo_registro", "=", "lead")
      .where("l.deletado_em", "is", null)
      .where("p.pendente", "=", false)
      .where("p.deletado_em", "is", null)
      .where("l.criado_em", ">=", inicioTs)
      .where("l.criado_em", "<=", fimTs);

    let qFup = db
      .selectFrom("lead_followups as f")
      .innerJoin("leads as l", "l.id", "f.lead_id")
      .innerJoin("pessoas as p", "p.id", "l.corretor_id")
      .select(sql<number>`count(*)::int`.as("total"))
      .where("l.tipo_registro", "=", "lead")
      .where("l.deletado_em", "is", null)
      .where("p.pendente", "=", false)
      .where("p.deletado_em", "is", null)
      .where("f.status", "=", "pendente");

    let qPortais = db
      .selectFrom("leads as l")
      .innerJoin("pessoa_corretor as pc", "pc.pessoa_id", "l.corretor_id")
      .innerJoin("pessoas as p", "p.id", "pc.pessoa_id")
      .leftJoin("listas_sistema as pt", "pt.id", "l.portal_origem_id")
      .select([
        sql<string>`coalesce(pt.nome, 'Sem portal')`.as("nome"),
        sql<number>`count(*)::int`.as("quantidade"),
      ])
      .where("l.tipo_registro", "=", "lead")
      .where("l.deletado_em", "is", null)
      .where("p.pendente", "=", false)
      .where("p.deletado_em", "is", null)
      .where("l.criado_em", ">=", inicioTs)
      .where("l.criado_em", "<=", fimTs);

    if (corretorId !== undefined && corretorId !== null) {
      qEtapas = qEtapas.where("l.corretor_id", "=", corretorId);
      qSla = qSla.where("l.corretor_id", "=", corretorId);
      qFup = qFup.where("l.corretor_id", "=", corretorId);
      qPortais = qPortais.where("l.corretor_id", "=", corretorId);
    }

    const [etapasRows, slaRes, fupRes, portais] = await Promise.all([
      qEtapas.groupBy("l.etapa").execute(),
      qSla.executeTakeFirst(),
      qFup.executeTakeFirst(),
      qPortais.groupBy(sql`1`).orderBy("quantidade", "desc").execute(),
    ]);

    const porEtapa = new Map(etapasRows.map((r) => [r.etapa, r.qtd]));
    const categorias = [...ETAPAS_FUNIL];
    const valoresEtapas = categorias.map((etapa) => porEtapa.get(etapa) ?? 0);

    const ganhos = porEtapa.get("ganho") ?? 0;
    const perdidos = porEtapa.get("perdido") ?? 0;
    const totalLeads = valoresEtapas.reduce((acc, v) => acc + v, 0);
    const ativos = totalLeads - ganhos - perdidos;
    const slaCumprido = slaRes?.cumprido ?? 0;
    const slaEstourado = slaRes?.estourado ?? 0;

    const total: TotaisComercialIndicador = {
      leads_total: totalLeads,
      leads_ativos: ativos,
      leads_ganhos: ganhos,
      leads_perdidos: perdidos,
      sla_cumprido: slaCumprido,
      sla_estourado: slaEstourado,
      followups_pendentes: fupRes?.total ?? 0,
      taxa_conversao_pb: calcularPontosBase(BigInt(ganhos), BigInt(totalLeads)),
      sla_cumprido_pb: calcularPontosBase(BigInt(slaCumprido), BigInt(totalLeads)),
    };

    return {
      total,
      categorias,
      series: [{ nome: "Leads por etapa", dados: valoresEtapas }],
      portais,
    };
  }

  async calcular(
    periodo: PeriodoResolvido,
    opcoes: { comparar?: boolean | undefined; corretorId?: number | null | undefined } = {},
  ) {
    const atual = await this.calcularJanela(periodo, opcoes.corretorId);
    const comparacao = opcoes.comparar
      ? await this.calcularJanela(periodo.anterior, opcoes.corretorId)
      : undefined;

    return {
      series: atual.series,
      categorias: atual.categorias,
      total: atual.total,
      portais: atual.portais,
      periodo: {
        tipo: periodo.tipo,
        inicio: periodo.inicio,
        fim: periodo.fim,
      },
      ...(comparacao ? { comparacao: { total: comparacao.total, periodo: periodo.anterior } } : {}),
    };
  }
}
