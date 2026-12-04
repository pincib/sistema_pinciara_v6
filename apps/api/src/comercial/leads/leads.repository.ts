import { Inject, Injectable } from "@nestjs/common";
import {
  type CanalInteracaoLead,
  type DirecaoInteracaoLead,
  DominioErro,
  ETAPAS_FUNIL,
  type EtapaFunil,
  type FiltroLeadsInput,
  type LeadImovelInput,
  type MotivoPerdaLead,
  type NivelInteresseImovel,
  normalizarTelefoneBr,
  type StatusFollowUpLead,
  type StatusSlaLead,
  type TipoFollowUpLead,
  type TipoRegistroLead,
} from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import { z } from "zod";
import type { BancoDados } from "../../../db/types.js";
import { escaparLike } from "../../shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface LeadImovelDto {
  imovel_id: number;
  imovel_codigo: string;
  imovel_endereco: string;
  prioridade: number;
  interesse: NivelInteresseImovel;
}

export interface LeadHistoricoEtapaDto {
  id: number;
  de_etapa: EtapaFunil;
  para_etapa: EtapaFunil;
  motivo: string | null;
  usuario_id: number | null;
  criado_em: string;
}

export interface LeadInteracaoDto {
  id: number;
  lead_id: number;
  canal: CanalInteracaoLead;
  direcao: DirecaoInteracaoLead;
  resultado: string;
  realizada_em: string;
  usuario_id: number | null;
  criado_em: string;
}

export interface LeadFollowUpDto {
  id: number;
  lead_id: number;
  tipo: TipoFollowUpLead;
  data_agendada: string;
  observacao: string | null;
  status: StatusFollowUpLead;
  usuario_id: number | null;
  concluido_em: string | null;
  criado_em: string;
}

export interface LeadReatribuicaoDto {
  id: number;
  lead_id: number;
  de_corretor_id: number | null;
  para_corretor_id: number;
  de_usuario_id: number | null;
  para_usuario_id: number | null;
  motivo: string;
  origem: "manual" | "sla";
  autor_usuario_id: number | null;
  criado_em: string;
}

export interface LeadDto {
  id: number;
  codigo: string;
  tipo_registro: TipoRegistroLead;
  nome: string;
  telefone: string | null;
  email: string | null;
  portal_origem_id: number | null;
  portal_origem_nome: string | null;
  corretor_id: number | null;
  corretor_nome: string | null;
  etapa: EtapaFunil;
  motivo_perda: MotivoPerdaLead | null;
  motivo_detalhe: string | null;
  status_sla: StatusSlaLead;
  data_limite_sla: string | null;
  data_primeiro_contato: string | null;
  orcamento_centavos: string | null;
  preferencias: string | null;
  campos: Record<string, unknown>;
  imovel_principal_id: number | null;
  imoveis: LeadImovelDto[];
  historico_etapas: LeadHistoricoEtapaDto[];
  interacoes: LeadInteracaoDto[];
  follow_ups: LeadFollowUpDto[];
  reatribuicoes: LeadReatribuicaoDto[];
  versao: number;
  criado_por: number | null;
  inquilino_pessoa_id: number | null;
  criado_em: string;
  atualizado_em: string;
  deletado_em: string | null;
}

export type MotivoContatoInvalido = "nome" | "contato_valido" | "portal" | "imovel";

export interface ContatoInvalidoDto {
  id: number;
  codigo: string;
  tipo_registro: TipoRegistroLead;
  nome: string;
  telefone: string | null;
  email: string | null;
  portal_origem_id: number | null;
  corretor_id: number | null;
  etapa: EtapaFunil;
  versao: number;
  qtd_imoveis: number;
  motivos_invalidos: MotivoContatoInvalido[];
  criado_em: string;
}

const EmailValidoSchema = z.string().trim().email();

export function avaliarMotivosInvalidosLead(item: {
  nome: string;
  telefone: string | null;
  email: string | null;
  portal_origem_id: number | null;
  qtd_imoveis: number;
}): MotivoContatoInvalido[] {
  const motivos: MotivoContatoInvalido[] = [];
  if (!item.nome || item.nome.trim().length < 2) {
    motivos.push("nome");
  }
  let temTelValido = false;
  if (item.telefone && item.telefone.trim() !== "") {
    try {
      normalizarTelefoneBr(item.telefone);
      temTelValido = true;
    } catch {
      temTelValido = false;
    }
  }
  const temEmailValido = Boolean(item.email && EmailValidoSchema.safeParse(item.email).success);
  if (!temTelValido && !temEmailValido) {
    motivos.push("contato_valido");
  }
  if (!item.portal_origem_id) {
    motivos.push("portal");
  }
  if (item.qtd_imoveis < 1) {
    motivos.push("imovel");
  }
  return motivos;
}

export interface MetricasFunilLeads {
  total_leads: number;
  por_etapa: Record<EtapaFunil, number>;
}

export interface NovoLeadPersistencia {
  codigo: string;
  tipo_registro: TipoRegistroLead;
  nome: string;
  telefone: string | null;
  email: string | null;
  portal_origem_id: number | null;
  corretor_id: number | null;
  etapa: EtapaFunil;
  status_sla: StatusSlaLead;
  data_limite_sla: Date | null;
  orcamento_centavos: bigint | null;
  preferencias: string | null;
  campos: Record<string, unknown>;
  criado_por: number | null;
  criado_em: Date;
  atualizado_em: Date;
  imoveis: Array<{ imovel_id: number; prioridade: number; interesse: NivelInteresseImovel }>;
}

export function normalizarImoveisComPrioridade(
  imoveis: readonly LeadImovelInput[],
): Array<{ imovel_id: number; prioridade: number; interesse: NivelInteresseImovel }> {
  const usadas = new Set<number>();
  let proxima = 1;
  const resultado = imoveis.map((item) => {
    let prio = item.prioridade;
    if (prio === undefined) {
      while (usadas.has(proxima)) {
        proxima++;
      }
      prio = proxima++;
    }
    if (usadas.has(prio)) {
      throw new DominioErro("VALIDACAO", "Prioridade repetida na lista de imóveis", {
        campos: { imoveis: "Cada imóvel deve ter uma prioridade única" },
      });
    }
    usadas.add(prio);
    return {
      imovel_id: item.imovel_id,
      prioridade: prio,
      interesse: item.interesse ?? "medio",
    };
  });
  return resultado.sort((a, b) => a.prioridade - b.prioridade);
}

@Injectable()
export class LeadsRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new DominioErro("ERRO_INTERNO", "Banco de dados indisponível");
    }
    return this.db;
  }

  async portalExiste(portalId: number, tx: Transaction<BancoDados>): Promise<boolean> {
    const row = await tx
      .selectFrom("listas_sistema")
      .select("id")
      .where("id", "=", portalId)
      .where("lista", "=", "portais_origem")
      .where("ativo", "=", true)
      .executeTakeFirst();
    return Boolean(row);
  }

  async corretorElegivelExiste(corretorId: number, tx: Transaction<BancoDados>): Promise<boolean> {
    const row = await tx
      .selectFrom("pessoas as p")
      .innerJoin("pessoa_papeis as pp", "pp.pessoa_id", "p.id")
      .select("p.id")
      .where("p.id", "=", corretorId)
      .where("pp.papel", "=", "corretor")
      .where("p.deletado_em", "is", null)
      .where("p.pendente", "=", false)
      .executeTakeFirst();
    return Boolean(row);
  }

  async verificarImoveisExistem(
    imovelIds: readonly number[],
    tx: Transaction<BancoDados>,
  ): Promise<void> {
    if (imovelIds.length === 0) {
      return;
    }
    const rows = await tx
      .selectFrom("imoveis")
      .select("id")
      .where("id", "in", [...imovelIds])
      .where("deletado_em", "is", null)
      .execute();
    if (rows.length !== imovelIds.length) {
      throw new DominioErro(
        "NAO_ENCONTRADO",
        "Um ou mais imóveis informados não foram encontrados",
      );
    }
  }

  async inserir(tx: Transaction<BancoDados>, dados: NovoLeadPersistencia): Promise<LeadDto> {
    const inserido = await tx
      .insertInto("leads")
      .values({
        codigo: dados.codigo,
        tipo_registro: dados.tipo_registro,
        nome: dados.nome,
        telefone: dados.telefone,
        email: dados.email,
        portal_origem_id: dados.portal_origem_id,
        corretor_id: dados.corretor_id,
        etapa: dados.etapa,
        motivo_perda: null,
        motivo_detalhe: null,
        status_sla: dados.status_sla,
        data_limite_sla: dados.data_limite_sla,
        data_primeiro_contato: null,
        orcamento_centavos: dados.orcamento_centavos,
        preferencias: dados.preferencias,
        campos: JSON.stringify(dados.campos) as unknown as Record<string, unknown>,
        criado_por: dados.criado_por,
        criado_em: dados.criado_em,
        atualizado_em: dados.atualizado_em,
        deletado_em: null,
      })
      .returning("id")
      .executeTakeFirstOrThrow();

    if (dados.imoveis.length > 0) {
      await tx
        .insertInto("lead_imoveis")
        .values(
          dados.imoveis.map((im) => ({
            lead_id: inserido.id,
            imovel_id: im.imovel_id,
            prioridade: im.prioridade,
            interesse: im.interesse,
          })),
        )
        .execute();
    }

    const ficha = await this.buscarPorId(inserido.id, tx);
    if (!ficha) {
      throw new DominioErro("ERRO_INTERNO", "Falha ao carregar lead recém-criado");
    }
    return ficha;
  }

  private async carregarPorIds(
    ids: number[],
    conn: Kysely<BancoDados> | Transaction<BancoDados>,
    incluirDeletado = false,
  ): Promise<LeadDto[]> {
    if (ids.length === 0) {
      return [];
    }
    let q = conn
      .selectFrom("leads as l")
      .leftJoin("listas_sistema as pt", "pt.id", "l.portal_origem_id")
      .leftJoin("pessoas as cor", "cor.id", "l.corretor_id")
      .select([
        "l.id",
        "l.codigo",
        "l.tipo_registro",
        "l.nome",
        "l.telefone",
        "l.email",
        "l.portal_origem_id",
        "pt.nome as portal_origem_nome",
        "l.corretor_id",
        "cor.nome as corretor_nome",
        "l.etapa",
        "l.motivo_perda",
        "l.motivo_detalhe",
        "l.status_sla",
        "l.data_limite_sla",
        "l.data_primeiro_contato",
        "l.orcamento_centavos",
        "l.preferencias",
        "l.campos",
        "l.versao",
        "l.criado_por",
        "l.inquilino_pessoa_id",
        "l.criado_em",
        "l.atualizado_em",
        "l.deletado_em",
      ])
      .where("l.id", "in", ids);

    if (!incluirDeletado) {
      q = q.where("l.deletado_em", "is", null);
    }

    const rows = await q.execute();
    if (rows.length === 0) {
      return [];
    }

    const [imoveisRows, historicoRows, interacoesRows, followUpsRows, reatribuicoesRows] =
      await Promise.all([
        conn
          .selectFrom("lead_imoveis as li")
          .innerJoin("imoveis as im", "im.id", "li.imovel_id")
          .select([
            "li.lead_id",
            "li.imovel_id",
            "im.codigo as imovel_codigo",
            "im.logradouro",
            "im.numero",
            "li.prioridade",
            "li.interesse",
          ])
          .where("li.lead_id", "in", ids)
          .orderBy("li.prioridade", "asc")
          .execute(),
        conn
          .selectFrom("lead_historico_etapas")
          .select(["id", "lead_id", "de_etapa", "para_etapa", "motivo", "usuario_id", "criado_em"])
          .where("lead_id", "in", ids)
          .orderBy("id", "desc")
          .execute(),
        conn
          .selectFrom("lead_interacoes")
          .select([
            "id",
            "lead_id",
            "canal",
            "direcao",
            "resultado",
            "realizada_em",
            "usuario_id",
            "criado_em",
          ])
          .where("lead_id", "in", ids)
          .orderBy("realizada_em", "desc")
          .orderBy("id", "desc")
          .execute(),
        conn
          .selectFrom("lead_followups")
          .select([
            "id",
            "lead_id",
            "tipo",
            sql<string>`to_char(data_agendada, 'YYYY-MM-DD')`.as("data_agendada"),
            "observacao",
            "status",
            "usuario_id",
            "concluido_em",
            "criado_em",
          ])
          .where("lead_id", "in", ids)
          .orderBy("data_agendada", "asc")
          .orderBy("id", "asc")
          .execute(),
        conn
          .selectFrom("lead_reatribuicoes")
          .select([
            "id",
            "lead_id",
            "de_corretor_id",
            "para_corretor_id",
            "de_usuario_id",
            "para_usuario_id",
            "motivo",
            "origem",
            "autor_usuario_id",
            "criado_em",
          ])
          .where("lead_id", "in", ids)
          .orderBy("id", "desc")
          .execute(),
      ]);

    const imoveisPorLead = new Map<number, LeadImovelDto[]>();
    for (const im of imoveisRows) {
      const lista = imoveisPorLead.get(im.lead_id) ?? [];
      lista.push({
        imovel_id: im.imovel_id,
        imovel_codigo: im.imovel_codigo,
        imovel_endereco: `${im.logradouro}, ${im.numero}`,
        prioridade: im.prioridade,
        interesse: im.interesse,
      });
      imoveisPorLead.set(im.lead_id, lista);
    }

    const histPorLead = new Map<number, LeadDto["historico_etapas"]>();
    for (const h of historicoRows) {
      const lista = histPorLead.get(h.lead_id) ?? [];
      lista.push({
        id: h.id,
        de_etapa: h.de_etapa,
        para_etapa: h.para_etapa,
        motivo: h.motivo,
        usuario_id: h.usuario_id,
        criado_em: h.criado_em.toISOString(),
      });
      histPorLead.set(h.lead_id, lista);
    }

    const interPorLead = new Map<number, LeadDto["interacoes"]>();
    for (const i of interacoesRows) {
      const lista = interPorLead.get(i.lead_id) ?? [];
      lista.push({
        id: i.id,
        lead_id: i.lead_id,
        canal: i.canal,
        direcao: i.direcao,
        resultado: i.resultado,
        realizada_em: i.realizada_em.toISOString(),
        usuario_id: i.usuario_id,
        criado_em: i.criado_em.toISOString(),
      });
      interPorLead.set(i.lead_id, lista);
    }

    const fupPorLead = new Map<number, LeadDto["follow_ups"]>();
    for (const f of followUpsRows) {
      const lista = fupPorLead.get(f.lead_id) ?? [];
      lista.push({
        id: f.id,
        lead_id: f.lead_id,
        tipo: f.tipo,
        data_agendada: f.data_agendada,
        observacao: f.observacao,
        status: f.status,
        usuario_id: f.usuario_id,
        concluido_em: f.concluido_em ? f.concluido_em.toISOString() : null,
        criado_em: f.criado_em.toISOString(),
      });
      fupPorLead.set(f.lead_id, lista);
    }

    const reatPorLead = new Map<number, LeadDto["reatribuicoes"]>();
    for (const r of reatribuicoesRows) {
      const lista = reatPorLead.get(r.lead_id) ?? [];
      lista.push({
        id: r.id,
        lead_id: r.lead_id,
        de_corretor_id: r.de_corretor_id,
        para_corretor_id: r.para_corretor_id,
        de_usuario_id: r.de_usuario_id,
        para_usuario_id: r.para_usuario_id,
        motivo: r.motivo,
        origem: r.origem,
        autor_usuario_id: r.autor_usuario_id,
        criado_em: r.criado_em.toISOString(),
      });
      reatPorLead.set(r.lead_id, lista);
    }

    const dtoPorId = new Map<number, LeadDto>();
    for (const row of rows) {
      const imoveis = imoveisPorLead.get(row.id) ?? [];
      dtoPorId.set(row.id, {
        id: row.id,
        codigo: row.codigo,
        tipo_registro: row.tipo_registro,
        nome: row.nome,
        telefone: row.telefone,
        email: row.email,
        portal_origem_id: row.portal_origem_id,
        portal_origem_nome: row.portal_origem_nome,
        corretor_id: row.corretor_id,
        corretor_nome: row.corretor_nome,
        etapa: row.etapa,
        motivo_perda: row.motivo_perda,
        motivo_detalhe: row.motivo_detalhe,
        status_sla: row.status_sla,
        data_limite_sla: row.data_limite_sla ? row.data_limite_sla.toISOString() : null,
        data_primeiro_contato: row.data_primeiro_contato
          ? row.data_primeiro_contato.toISOString()
          : null,
        orcamento_centavos:
          row.orcamento_centavos !== null && row.orcamento_centavos !== undefined
            ? String(row.orcamento_centavos)
            : null,
        preferencias: row.preferencias,
        campos: (row.campos ?? {}) as Record<string, unknown>,
        imovel_principal_id: imoveis[0]?.imovel_id ?? null,
        imoveis,
        historico_etapas: histPorLead.get(row.id) ?? [],
        interacoes: interPorLead.get(row.id) ?? [],
        follow_ups: fupPorLead.get(row.id) ?? [],
        reatribuicoes: reatPorLead.get(row.id) ?? [],
        versao: row.versao,
        criado_por: row.criado_por,
        inquilino_pessoa_id: row.inquilino_pessoa_id,
        criado_em: row.criado_em.toISOString(),
        atualizado_em: row.atualizado_em.toISOString(),
        deletado_em: row.deletado_em ? row.deletado_em.toISOString() : null,
      });
    }

    return ids.map((id) => dtoPorId.get(id)).filter((d): d is LeadDto => d !== undefined);
  }

  async buscarPorId(
    id: number,
    executor?: Kysely<BancoDados> | Transaction<BancoDados>,
    incluirDeletado = false,
  ): Promise<LeadDto | null> {
    const conn = executor ?? this.exigirBanco();
    const lista = await this.carregarPorIds([id], conn, incluirDeletado);
    return lista[0] ?? null;
  }

  async listar(filtros: FiltroLeadsInput): Promise<{
    dados: LeadDto[];
    pagina: number;
    limite: number;
    total: number;
    metricas: MetricasFunilLeads;
  }> {
    const db = this.exigirBanco();
    const aplicarFiltros = <T extends ReturnType<typeof db.selectFrom<"leads">>>(qb: T) => {
      let q = qb;
      q = filtros.lixeira
        ? (q.where("deletado_em", "is not", null) as T)
        : (q.where("deletado_em", "is", null) as T);
      if (filtros.tipo_registro) {
        q = q.where("tipo_registro", "=", filtros.tipo_registro) as T;
      }
      if (filtros.etapa) {
        q = q.where("etapa", "=", filtros.etapa) as T;
      }
      if (filtros.corretor_id) {
        q = q.where("corretor_id", "=", filtros.corretor_id) as T;
      }
      if (filtros.status_sla) {
        q = q.where("status_sla", "=", filtros.status_sla) as T;
      }
      if (filtros.portal_origem_id) {
        q = q.where("portal_origem_id", "=", filtros.portal_origem_id) as T;
      }
      if (filtros.q) {
        const termo = `%${escaparLike(filtros.q.toLowerCase())}%`;
        q = q.where((eb) =>
          eb.or([
            eb(sql<boolean>`lower(nome) LIKE ${termo} ESCAPE '\\'`, "=", true),
            eb(sql<boolean>`lower(codigo) LIKE ${termo} ESCAPE '\\'`, "=", true),
            eb(sql<boolean>`coalesce(telefone, '') LIKE ${termo} ESCAPE '\\'`, "=", true),
            eb(sql<boolean>`lower(coalesce(email, '')) LIKE ${termo} ESCAPE '\\'`, "=", true),
          ]),
        ) as T;
      }
      return q;
    };

    const contagem = await aplicarFiltros(db.selectFrom("leads"))
      .select(sql<number>`count(*)::int`.as("total"))
      .executeTakeFirst();

    const offset = (filtros.pagina - 1) * filtros.limite;
    let qIds = aplicarFiltros(db.selectFrom("leads")).select("id");
    switch (filtros.ordem) {
      case "id:asc":
        qIds = qIds.orderBy("id", "asc");
        break;
      case "nome:asc":
        qIds = qIds.orderBy("nome", "asc").orderBy("id", "desc");
        break;
      case "nome:desc":
        qIds = qIds.orderBy("nome", "desc").orderBy("id", "desc");
        break;
      case "criado_em:asc":
        qIds = qIds.orderBy("criado_em", "asc").orderBy("id", "asc");
        break;
      case "criado_em:desc":
        qIds = qIds.orderBy("criado_em", "desc").orderBy("id", "desc");
        break;
      default:
        qIds = qIds.orderBy("id", "desc");
    }

    const ids = await qIds.limit(filtros.limite).offset(offset).execute();
    const dados = await this.carregarPorIds(
      ids.map((r) => r.id),
      db,
      filtros.lixeira,
    );

    const metricasRows = await db
      .selectFrom("leads")
      .select(["etapa", sql<number>`count(*)::int`.as("qtd")])
      .where("deletado_em", "is", null)
      .where("tipo_registro", "=", "lead")
      .groupBy("etapa")
      .execute();

    const porEtapa = Object.fromEntries(ETAPAS_FUNIL.map((e) => [e, 0])) as Record<
      EtapaFunil,
      number
    >;
    let totalLeads = 0;
    for (const m of metricasRows) {
      porEtapa[m.etapa] = m.qtd;
      totalLeads += m.qtd;
    }

    return {
      dados,
      pagina: filtros.pagina,
      limite: filtros.limite,
      total: contagem?.total ?? 0,
      metricas: {
        total_leads: totalLeads,
        por_etapa: porEtapa,
      },
    };
  }

  private async substituirImoveis(
    tx: Transaction<BancoDados>,
    leadId: number,
    imoveis: Array<{ imovel_id: number; prioridade: number; interesse: NivelInteresseImovel }>,
  ): Promise<void> {
    await tx.deleteFrom("lead_imoveis").where("lead_id", "=", leadId).execute();
    if (imoveis.length > 0) {
      await tx
        .insertInto("lead_imoveis")
        .values(
          imoveis.map((im) => ({
            lead_id: leadId,
            imovel_id: im.imovel_id,
            prioridade: im.prioridade,
            interesse: im.interesse,
          })),
        )
        .execute();
    }
  }

  async atualizar(
    id: number,
    versao: number,
    camposUpdate: Partial<{
      nome: string;
      telefone: string | null;
      email: string | null;
      portal_origem_id: number | null;
      orcamento_centavos: bigint | null;
      preferencias: string | null;
      campos: Record<string, unknown>;
    }>,
    imoveis:
      | Array<{ imovel_id: number; prioridade: number; interesse: NivelInteresseImovel }>
      | undefined,
    tx: Transaction<BancoDados>,
  ): Promise<LeadDto | null> {
    const atualizado = await tx
      .updateTable("leads")
      .set({
        ...(camposUpdate.nome !== undefined ? { nome: camposUpdate.nome } : {}),
        ...(camposUpdate.telefone !== undefined ? { telefone: camposUpdate.telefone } : {}),
        ...(camposUpdate.email !== undefined ? { email: camposUpdate.email } : {}),
        ...(camposUpdate.portal_origem_id !== undefined
          ? { portal_origem_id: camposUpdate.portal_origem_id }
          : {}),
        ...(camposUpdate.orcamento_centavos !== undefined
          ? { orcamento_centavos: camposUpdate.orcamento_centavos }
          : {}),
        ...(camposUpdate.preferencias !== undefined
          ? { preferencias: camposUpdate.preferencias }
          : {}),
        ...(camposUpdate.campos !== undefined
          ? { campos: JSON.stringify(camposUpdate.campos) as unknown as Record<string, unknown> }
          : {}),
        atualizado_em: new Date(),
      })
      .where("id", "=", id)
      .where("versao", "=", versao)
      .where("deletado_em", "is", null)
      .returning("id")
      .executeTakeFirst();

    if (!atualizado) {
      return null;
    }

    if (imoveis !== undefined) {
      await this.substituirImoveis(tx, id, imoveis);
    }

    return this.buscarPorId(id, tx);
  }

  async promoverParaLead(
    params: {
      id: number;
      versao: number;
      nome: string;
      telefone: string | null;
      email: string | null;
      portalOrigemId: number;
      corretorId: number;
      dataLimiteSla: Date;
      imoveis?: Array<{ imovel_id: number; prioridade: number; interesse: NivelInteresseImovel }>;
    },
    tx: Transaction<BancoDados>,
  ): Promise<LeadDto | null> {
    const atualizado = await tx
      .updateTable("leads")
      .set({
        tipo_registro: "lead",
        nome: params.nome,
        telefone: params.telefone,
        email: params.email,
        portal_origem_id: params.portalOrigemId,
        corretor_id: params.corretorId,
        etapa: "novo",
        status_sla: "pendente",
        data_limite_sla: params.dataLimiteSla,
        atualizado_em: new Date(),
      })
      .where("id", "=", params.id)
      .where("versao", "=", params.versao)
      .where("deletado_em", "is", null)
      .returning("id")
      .executeTakeFirst();

    if (!atualizado) {
      return null;
    }

    if (params.imoveis !== undefined) {
      await this.substituirImoveis(tx, params.id, params.imoveis);
    }

    return this.buscarPorId(params.id, tx);
  }

  async listarContatosInvalidos(): Promise<{ dados: ContatoInvalidoDto[]; total: number }> {
    const db = this.exigirBanco();
    const rows = await db
      .selectFrom("leads as l")
      .leftJoin("lead_imoveis as li", "li.lead_id", "l.id")
      .select([
        "l.id",
        "l.codigo",
        "l.tipo_registro",
        "l.nome",
        "l.telefone",
        "l.email",
        "l.portal_origem_id",
        "l.corretor_id",
        "l.etapa",
        "l.versao",
        "l.criado_em",
        sql<number>`count(li.imovel_id)::int`.as("qtd_imoveis"),
      ])
      .where("l.deletado_em", "is", null)
      .groupBy("l.id")
      .orderBy("l.id", "desc")
      .execute();

    const invalidos: ContatoInvalidoDto[] = [];
    for (const r of rows) {
      const motivos = avaliarMotivosInvalidosLead({
        nome: r.nome,
        telefone: r.telefone,
        email: r.email,
        portal_origem_id: r.portal_origem_id,
        qtd_imoveis: r.qtd_imoveis,
      });
      if (motivos.length > 0) {
        invalidos.push({
          id: r.id,
          codigo: r.codigo,
          tipo_registro: r.tipo_registro,
          nome: r.nome,
          telefone: r.telefone,
          email: r.email,
          portal_origem_id: r.portal_origem_id,
          corretor_id: r.corretor_id,
          etapa: r.etapa,
          versao: r.versao,
          qtd_imoveis: r.qtd_imoveis,
          motivos_invalidos: motivos,
          criado_em: r.criado_em.toISOString(),
        });
      }
    }

    return { dados: invalidos, total: invalidos.length };
  }

  async bloquearParaEtapa(
    id: number,
    tx: Transaction<BancoDados>,
  ): Promise<{
    id: number;
    tipo_registro: TipoRegistroLead;
    etapa: EtapaFunil;
    corretor_id: number | null;
    data_primeiro_contato: Date | null;
    status_sla: StatusSlaLead;
    data_limite_sla: Date | null;
    inquilino_pessoa_id: number | null;
    versao: number;
  } | null> {
    const row = await tx
      .selectFrom("leads")
      .select([
        "id",
        "tipo_registro",
        "etapa",
        "corretor_id",
        "data_primeiro_contato",
        "status_sla",
        "data_limite_sla",
        "inquilino_pessoa_id",
        "versao",
      ])
      .where("id", "=", id)
      .where("deletado_em", "is", null)
      .forUpdate()
      .executeTakeFirst();
    return row ?? null;
  }

  async obterUsuarioIdCorretor(
    corretorPessoaId: number | null,
    tx: Transaction<BancoDados>,
  ): Promise<number | null> {
    if (!corretorPessoaId) {
      return null;
    }
    const row = await tx
      .selectFrom("pessoa_corretor")
      .select("usuario_id")
      .where("pessoa_id", "=", corretorPessoaId)
      .executeTakeFirst();
    return row?.usuario_id ?? null;
  }

  async inserirInteracao(
    params: {
      leadId: number;
      canal: CanalInteracaoLead;
      direcao: DirecaoInteracaoLead;
      resultado: string;
      realizadaEm: Date;
      usuarioId: number | null;
      atualizarPrimeiroContato: boolean;
    },
    tx: Transaction<BancoDados>,
  ): Promise<{ interacao: LeadInteracaoDto; lead: LeadDto }> {
    const inserida = await tx
      .insertInto("lead_interacoes")
      .values({
        lead_id: params.leadId,
        canal: params.canal,
        direcao: params.direcao,
        resultado: params.resultado,
        realizada_em: params.realizadaEm,
        usuario_id: params.usuarioId,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    if (params.atualizarPrimeiroContato) {
      await tx
        .updateTable("leads")
        .set({
          data_primeiro_contato: params.realizadaEm,
          status_sla: "cumprido",
          atualizado_em: new Date(),
        })
        .where("id", "=", params.leadId)
        .execute();
    }

    const lead = await this.buscarPorId(params.leadId, tx);
    if (!lead) {
      throw new DominioErro("NAO_ENCONTRADO", "Lead não encontrado");
    }

    return {
      interacao: {
        id: inserida.id,
        lead_id: inserida.lead_id,
        canal: inserida.canal,
        direcao: inserida.direcao,
        resultado: inserida.resultado,
        realizada_em: inserida.realizada_em.toISOString(),
        usuario_id: inserida.usuario_id,
        criado_em: inserida.criado_em.toISOString(),
      },
      lead,
    };
  }

  async criarOuObterFollowUp(
    params: {
      leadId: number;
      tipo: TipoFollowUpLead;
      dataAgendada: string;
      observacao: string | null;
      usuarioId: number | null;
    },
    tx: Transaction<BancoDados>,
  ): Promise<{ followup: LeadFollowUpDto; duplicado: boolean }> {
    const inserido = await tx
      .insertInto("lead_followups")
      .values({
        lead_id: params.leadId,
        tipo: params.tipo,
        data_agendada: params.dataAgendada,
        observacao: params.observacao,
        status: "pendente",
        usuario_id: params.usuarioId,
        concluido_em: null,
      })
      .onConflict((oc) => oc.columns(["lead_id", "data_agendada", "tipo"]).doNothing())
      .returning([
        "id",
        "lead_id",
        "tipo",
        sql<string>`to_char(data_agendada, 'YYYY-MM-DD')`.as("data_agendada"),
        "observacao",
        "status",
        "usuario_id",
        "concluido_em",
        "criado_em",
      ])
      .executeTakeFirst();

    if (inserido) {
      return {
        duplicado: false,
        followup: {
          id: inserido.id,
          lead_id: inserido.lead_id,
          tipo: inserido.tipo,
          data_agendada: inserido.data_agendada,
          observacao: inserido.observacao,
          status: inserido.status,
          usuario_id: inserido.usuario_id,
          concluido_em: null,
          criado_em: inserido.criado_em.toISOString(),
        },
      };
    }

    const existente = await tx
      .selectFrom("lead_followups")
      .select([
        "id",
        "lead_id",
        "tipo",
        sql<string>`to_char(data_agendada, 'YYYY-MM-DD')`.as("data_agendada"),
        "observacao",
        "status",
        "usuario_id",
        "concluido_em",
        "criado_em",
      ])
      .where("lead_id", "=", params.leadId)
      .where("data_agendada", "=", params.dataAgendada)
      .where("tipo", "=", params.tipo)
      .executeTakeFirstOrThrow();

    return {
      duplicado: true,
      followup: {
        id: existente.id,
        lead_id: existente.lead_id,
        tipo: existente.tipo,
        data_agendada: existente.data_agendada,
        observacao: existente.observacao,
        status: existente.status,
        usuario_id: existente.usuario_id,
        concluido_em: existente.concluido_em ? existente.concluido_em.toISOString() : null,
        criado_em: existente.criado_em.toISOString(),
      },
    };
  }

  async atualizarStatusFollowUp(
    id: number,
    novoStatus: "concluido" | "cancelado",
    agora: Date,
    tx: Transaction<BancoDados>,
  ): Promise<{ anterior: LeadFollowUpDto; atual: LeadFollowUpDto }> {
    const row = await tx
      .selectFrom("lead_followups as f")
      .innerJoin("leads as l", "l.id", "f.lead_id")
      .select([
        "f.id",
        "f.lead_id",
        "f.tipo",
        sql<string>`to_char(f.data_agendada, 'YYYY-MM-DD')`.as("data_agendada"),
        "f.observacao",
        "f.status",
        "f.usuario_id",
        "f.concluido_em",
        "f.criado_em",
      ])
      .where("f.id", "=", id)
      .where("l.deletado_em", "is", null)
      .forUpdate()
      .executeTakeFirst();

    if (!row) {
      throw new DominioErro("NAO_ENCONTRADO", "Follow-up não encontrado");
    }

    if (row.status !== "pendente") {
      throw new DominioErro("REGRA_NEGOCIO", `Follow-up já está com status ${row.status}`);
    }

    const atualizado = await tx
      .updateTable("lead_followups")
      .set({
        status: novoStatus,
        concluido_em: agora,
      })
      .where("id", "=", id)
      .returning([
        "id",
        "lead_id",
        "tipo",
        sql<string>`to_char(data_agendada, 'YYYY-MM-DD')`.as("data_agendada"),
        "observacao",
        "status",
        "usuario_id",
        "concluido_em",
        "criado_em",
      ])
      .executeTakeFirstOrThrow();

    return {
      anterior: {
        id: row.id,
        lead_id: row.lead_id,
        tipo: row.tipo,
        data_agendada: row.data_agendada,
        observacao: row.observacao,
        status: row.status,
        usuario_id: row.usuario_id,
        concluido_em: row.concluido_em ? row.concluido_em.toISOString() : null,
        criado_em: row.criado_em.toISOString(),
      },
      atual: {
        id: atualizado.id,
        lead_id: atualizado.lead_id,
        tipo: atualizado.tipo,
        data_agendada: atualizado.data_agendada,
        observacao: atualizado.observacao,
        status: atualizado.status,
        usuario_id: atualizado.usuario_id,
        concluido_em: atualizado.concluido_em ? atualizado.concluido_em.toISOString() : null,
        criado_em: atualizado.criado_em.toISOString(),
      },
    };
  }

  async reatribuirCorretor(
    params: {
      id: number;
      versao?: number;
      deCorretorId: number | null;
      paraCorretorId: number;
      motivo: string;
      origem: "manual" | "sla";
      autorUsuarioId: number | null;
      novoStatusSla?: StatusSlaLead;
      novoPrazoSla?: Date | null;
    },
    tx: Transaction<BancoDados>,
  ): Promise<LeadDto | null> {
    const deUsuarioId = await this.obterUsuarioIdCorretor(params.deCorretorId, tx);
    const paraUsuarioId = await this.obterUsuarioIdCorretor(params.paraCorretorId, tx);

    let q = tx
      .updateTable("leads")
      .set({
        corretor_id: params.paraCorretorId,
        ...(params.novoStatusSla !== undefined ? { status_sla: params.novoStatusSla } : {}),
        ...(params.novoPrazoSla !== undefined ? { data_limite_sla: params.novoPrazoSla } : {}),
        atualizado_em: new Date(),
      })
      .where("id", "=", params.id)
      .where("deletado_em", "is", null);

    if (params.versao !== undefined) {
      q = q.where("versao", "=", params.versao);
    }

    const atualizado = await q.returning("id").executeTakeFirst();
    if (!atualizado) {
      return null;
    }

    await tx
      .insertInto("lead_reatribuicoes")
      .values({
        lead_id: params.id,
        de_corretor_id: params.deCorretorId,
        para_corretor_id: params.paraCorretorId,
        de_usuario_id: deUsuarioId,
        para_usuario_id: paraUsuarioId,
        motivo: params.motivo,
        origem: params.origem,
        autor_usuario_id: params.autorUsuarioId,
      })
      .execute();

    return this.buscarPorId(params.id, tx);
  }

  async gravarTransicaoEtapa(
    params: {
      id: number;
      versao: number;
      deEtapa: EtapaFunil;
      paraEtapa: EtapaFunil;
      motivoPerda: MotivoPerdaLead | null;
      motivoDetalhe: string | null;
      historicoMotivo: string | null;
      usuarioId: number | null;
      inquilinoPessoaId?: number | null;
    },
    tx: Transaction<BancoDados>,
  ): Promise<LeadDto | null> {
    const atualizado = await tx
      .updateTable("leads")
      .set({
        etapa: params.paraEtapa,
        motivo_perda: params.motivoPerda,
        motivo_detalhe: params.motivoDetalhe,
        ...(params.inquilinoPessoaId !== undefined
          ? { inquilino_pessoa_id: params.inquilinoPessoaId }
          : {}),
        atualizado_em: new Date(),
      })
      .where("id", "=", params.id)
      .where("versao", "=", params.versao)
      .where("deletado_em", "is", null)
      .returning("id")
      .executeTakeFirst();

    if (!atualizado) {
      return null;
    }

    await tx
      .insertInto("lead_historico_etapas")
      .values({
        lead_id: params.id,
        de_etapa: params.deEtapa,
        para_etapa: params.paraEtapa,
        motivo: params.historicoMotivo,
        usuario_id: params.usuarioId,
      })
      .execute();

    return this.buscarPorId(params.id, tx);
  }
}
