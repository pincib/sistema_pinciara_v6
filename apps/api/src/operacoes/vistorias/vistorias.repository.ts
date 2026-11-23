import { Inject, Injectable } from "@nestjs/common";
import {
  DominioErro,
  type EstadoItemVistoria,
  type EstadoVistoria,
  type FiltroVistoriasInput,
  type TipoVistoria,
} from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { escaparLike } from "../../shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface VistoriaItemDto {
  id: number;
  vistoria_id: number;
  comodo: string;
  item: string;
  estado: EstadoItemVistoria;
  observacao: string | null;
  anexo_ids: number[];
  criado_em: string;
  atualizado_em: string;
}

export interface VistoriaDto {
  id: number;
  codigo: string;
  imovel_id: number;
  imovel_codigo: string;
  contrato_id: number | null;
  tipo: TipoVistoria;
  data: string;
  laudo_emitido_em: string | null;
  prazo_contestacao_ate: string | null;
  estado: EstadoVistoria;
  contestacao_texto: string | null;
  contestada_em: string | null;
  observacoes: string | null;
  itens: VistoriaItemDto[];
  versao: number;
  criado_por: number | null;
  criado_em: string;
  atualizado_em: string;
  deletado_em: string | null;
}

@Injectable()
export class VistoriasRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new DominioErro("ERRO_INTERNO", "Banco de dados indisponível");
    }
    return this.db;
  }

  async buscarPorId(
    id: number,
    executor?: Kysely<BancoDados> | Transaction<BancoDados>,
    incluirDeletado = false,
  ): Promise<VistoriaDto | null> {
    const conn = executor ?? this.exigirBanco();
    let q = conn
      .selectFrom("vistorias as v")
      .innerJoin("imoveis as im", "im.id", "v.imovel_id")
      .select([
        "v.id",
        "v.codigo",
        "v.imovel_id",
        "im.codigo as imovel_codigo",
        "v.contrato_id",
        "v.tipo",
        "v.data",
        "v.laudo_emitido_em",
        "v.prazo_contestacao_ate",
        "v.estado",
        "v.contestacao_texto",
        "v.contestada_em",
        "v.observacoes",
        "v.versao",
        "v.criado_por",
        "v.criado_em",
        "v.atualizado_em",
        "v.deletado_em",
      ])
      .where("v.id", "=", id);

    if (!incluirDeletado) {
      q = q.where("v.deletado_em", "is", null);
    }

    const row = await q.executeTakeFirst();
    if (!row) {
      return null;
    }

    const itens = await conn
      .selectFrom("vistoria_itens")
      .selectAll()
      .where("vistoria_id", "=", id)
      .orderBy("comodo", "asc")
      .orderBy("item", "asc")
      .execute();

    return {
      id: row.id,
      codigo: row.codigo,
      imovel_id: row.imovel_id,
      imovel_codigo: row.imovel_codigo,
      contrato_id: row.contrato_id,
      tipo: row.tipo,
      data: row.data,
      laudo_emitido_em: row.laudo_emitido_em ? row.laudo_emitido_em.toISOString() : null,
      prazo_contestacao_ate: row.prazo_contestacao_ate,
      estado: row.estado,
      contestacao_texto: row.contestacao_texto,
      contestada_em: row.contestada_em ? row.contestada_em.toISOString() : null,
      observacoes: row.observacoes,
      itens: itens.map((it) => ({
        id: it.id,
        vistoria_id: it.vistoria_id,
        comodo: it.comodo,
        item: it.item,
        estado: it.estado,
        observacao: it.observacao,
        anexo_ids: it.anexo_ids,
        criado_em: it.criado_em.toISOString(),
        atualizado_em: it.atualizado_em.toISOString(),
      })),
      versao: row.versao,
      criado_por: row.criado_por,
      criado_em: row.criado_em.toISOString(),
      atualizado_em: row.atualizado_em.toISOString(),
      deletado_em: row.deletado_em ? row.deletado_em.toISOString() : null,
    };
  }

  async listar(filtro: FiltroVistoriasInput): Promise<{
    dados: Omit<VistoriaDto, "itens">[];
    total: number;
    pagina: number;
    limite: number;
  }> {
    const db = this.exigirBanco();
    const aplicarFiltros = <Q extends ReturnType<typeof db.selectFrom<"vistorias as v">>>(q: Q) => {
      let query = q;
      if (filtro.lixeira) {
        query = query.where("v.deletado_em", "is not", null) as Q;
      } else {
        query = query.where("v.deletado_em", "is", null) as Q;
      }
      if (filtro.imovel_id) {
        query = query.where("v.imovel_id", "=", filtro.imovel_id) as Q;
      }
      if (filtro.contrato_id) {
        query = query.where("v.contrato_id", "=", filtro.contrato_id) as Q;
      }
      if (filtro.tipo) {
        query = query.where("v.tipo", "=", filtro.tipo) as Q;
      }
      if (filtro.estado) {
        query = query.where("v.estado", "=", filtro.estado) as Q;
      }
      if (filtro.q) {
        const padrao = `%${escaparLike(filtro.q.toLowerCase())}%`;
        query = query.where(
          sql<boolean>`lower(v.codigo) LIKE ${padrao} ESCAPE '\\'`,
          "=",
          true,
        ) as Q;
      }
      return query;
    };

    const totalRow = await aplicarFiltros(
      db.selectFrom("vistorias as v").select(sql<number>`count(*)::int`.as("total")),
    ).executeTakeFirst();

    const offset = (filtro.pagina - 1) * filtro.limite;
    const rows = await aplicarFiltros(
      db
        .selectFrom("vistorias as v")
        .innerJoin("imoveis as im", "im.id", "v.imovel_id")
        .select([
          "v.id",
          "v.codigo",
          "v.imovel_id",
          "im.codigo as imovel_codigo",
          "v.contrato_id",
          "v.tipo",
          "v.data",
          "v.laudo_emitido_em",
          "v.prazo_contestacao_ate",
          "v.estado",
          "v.contestacao_texto",
          "v.contestada_em",
          "v.observacoes",
          "v.versao",
          "v.criado_por",
          "v.criado_em",
          "v.atualizado_em",
          "v.deletado_em",
        ]),
    )
      .orderBy("v.id", "desc")
      .limit(filtro.limite)
      .offset(offset)
      .execute();

    return {
      dados: rows.map((row) => ({
        id: row.id,
        codigo: row.codigo,
        imovel_id: row.imovel_id,
        imovel_codigo: row.imovel_codigo,
        contrato_id: row.contrato_id,
        tipo: row.tipo,
        data: row.data,
        laudo_emitido_em: row.laudo_emitido_em ? row.laudo_emitido_em.toISOString() : null,
        prazo_contestacao_ate: row.prazo_contestacao_ate,
        estado: row.estado,
        contestacao_texto: row.contestacao_texto,
        contestada_em: row.contestada_em ? row.contestada_em.toISOString() : null,
        observacoes: row.observacoes,
        versao: row.versao,
        criado_por: row.criado_por,
        criado_em: row.criado_em.toISOString(),
        atualizado_em: row.atualizado_em.toISOString(),
        deletado_em: row.deletado_em ? row.deletado_em.toISOString() : null,
      })),
      total: totalRow?.total ?? 0,
      pagina: filtro.pagina,
      limite: filtro.limite,
    };
  }
}
