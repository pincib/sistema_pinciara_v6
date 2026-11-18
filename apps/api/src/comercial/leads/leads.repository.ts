import { Inject, Injectable } from "@nestjs/common";
import {
  DominioErro,
  ETAPAS_FUNIL,
  type EtapaFunil,
  type FiltroLeadsInput,
  type LeadImovelInput,
  type MotivoPerdaLead,
  type NivelInteresseImovel,
  type StatusSlaLead,
  type TipoRegistroLead,
} from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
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
  versao: number;
  criado_por: number | null;
  criado_em: string;
  atualizado_em: string;
  deletado_em: string | null;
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

  async buscarPorId(
    id: number,
    executor?: Kysely<BancoDados> | Transaction<BancoDados>,
    incluirDeletado = false,
  ): Promise<LeadDto | null> {
    const conn = executor ?? this.exigirBanco();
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
        "l.criado_em",
        "l.atualizado_em",
        "l.deletado_em",
      ])
      .where("l.id", "=", id);

    if (!incluirDeletado) {
      q = q.where("l.deletado_em", "is", null);
    }

    const row = await q.executeTakeFirst();
    if (!row) {
      return null;
    }

    const imoveisRows = await conn
      .selectFrom("lead_imoveis as li")
      .innerJoin("imoveis as im", "im.id", "li.imovel_id")
      .select([
        "li.imovel_id",
        "im.codigo as imovel_codigo",
        "im.logradouro",
        "im.numero",
        "li.prioridade",
        "li.interesse",
      ])
      .where("li.lead_id", "=", id)
      .orderBy("li.prioridade", "asc")
      .execute();

    const imoveis: LeadImovelDto[] = imoveisRows.map((im) => ({
      imovel_id: im.imovel_id,
      imovel_codigo: im.imovel_codigo,
      imovel_endereco: `${im.logradouro}, ${im.numero}`,
      prioridade: im.prioridade,
      interesse: im.interesse,
    }));

    const historicoRows = await conn
      .selectFrom("lead_historico_etapas")
      .select(["id", "de_etapa", "para_etapa", "motivo", "usuario_id", "criado_em"])
      .where("lead_id", "=", id)
      .orderBy("id", "desc")
      .execute();

    return {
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
      historico_etapas: historicoRows.map((h) => ({
        id: h.id,
        de_etapa: h.de_etapa,
        para_etapa: h.para_etapa,
        motivo: h.motivo,
        usuario_id: h.usuario_id,
        criado_em: h.criado_em.toISOString(),
      })),
      versao: row.versao,
      criado_por: row.criado_por,
      criado_em: row.criado_em.toISOString(),
      atualizado_em: row.atualizado_em.toISOString(),
      deletado_em: row.deletado_em ? row.deletado_em.toISOString() : null,
    };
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
        const termo = `%${filtros.q.toLowerCase()}%`;
        q = q.where((eb) =>
          eb.or([
            eb(sql<boolean>`lower(nome) LIKE ${termo}`, "=", true),
            eb(sql<boolean>`lower(codigo) LIKE ${termo}`, "=", true),
            eb(sql<boolean>`coalesce(telefone, '') LIKE ${termo}`, "=", true),
            eb(sql<boolean>`lower(coalesce(email, '')) LIKE ${termo}`, "=", true),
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
    const dados: LeadDto[] = [];
    for (const row of ids) {
      const ficha = await this.buscarPorId(row.id, db, filtros.lixeira);
      if (ficha) {
        dados.push(ficha);
      }
    }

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

  async atualizar(
    id: number,
    versao: number,
    camposUpdate: Partial<{
      nome: string;
      telefone: string | null;
      email: string | null;
      portal_origem_id: number | null;
      corretor_id: number | null;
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
        ...(camposUpdate.corretor_id !== undefined
          ? { corretor_id: camposUpdate.corretor_id }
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
      await tx.deleteFrom("lead_imoveis").where("lead_id", "=", id).execute();
      if (imoveis.length > 0) {
        await tx
          .insertInto("lead_imoveis")
          .values(
            imoveis.map((im) => ({
              lead_id: id,
              imovel_id: im.imovel_id,
              prioridade: im.prioridade,
              interesse: im.interesse,
            })),
          )
          .execute();
      }
    }

    return this.buscarPorId(id, tx);
  }

  async bloquearParaEtapa(
    id: number,
    tx: Transaction<BancoDados>,
  ): Promise<{
    id: number;
    tipo_registro: TipoRegistroLead;
    etapa: EtapaFunil;
    versao: number;
  } | null> {
    const row = await tx
      .selectFrom("leads")
      .select(["id", "tipo_registro", "etapa", "versao"])
      .where("id", "=", id)
      .where("deletado_em", "is", null)
      .forUpdate()
      .executeTakeFirst();
    return row ?? null;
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
    },
    tx: Transaction<BancoDados>,
  ): Promise<LeadDto | null> {
    const atualizado = await tx
      .updateTable("leads")
      .set({
        etapa: params.paraEtapa,
        motivo_perda: params.motivoPerda,
        motivo_detalhe: params.motivoDetalhe,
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
