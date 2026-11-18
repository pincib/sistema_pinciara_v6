import { Inject, Injectable } from "@nestjs/common";
import {
  type ConcessionariaTitularidade,
  DominioErro,
  type EstadoTrocaTitularidade,
  type FiltroTrocasTitularidadeInput,
} from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface TrocaTitularidadeDto {
  id: number;
  imovel_id: number;
  imovel_codigo: string;
  contrato_id: number;
  concessionaria: ConcessionariaTitularidade;
  protocolo: string | null;
  estado: EstadoTrocaTitularidade;
  justificativa: string | null;
  observacoes: string | null;
  criado_por: number | null;
  criado_em: string;
  atualizado_em: string;
}

@Injectable()
export class TrocasRepository {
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
  ): Promise<TrocaTitularidadeDto | null> {
    const conn = executor ?? this.exigirBanco();
    const row = await conn
      .selectFrom("trocas_titularidade as t")
      .innerJoin("imoveis as im", "im.id", "t.imovel_id")
      .select([
        "t.id",
        "t.imovel_id",
        "im.codigo as imovel_codigo",
        "t.contrato_id",
        "t.concessionaria",
        "t.protocolo",
        "t.estado",
        "t.justificativa",
        "t.observacoes",
        "t.criado_por",
        "t.criado_em",
        "t.atualizado_em",
      ])
      .where("t.id", "=", id)
      .executeTakeFirst();

    if (!row) {
      return null;
    }

    return {
      id: row.id,
      imovel_id: row.imovel_id,
      imovel_codigo: row.imovel_codigo,
      contrato_id: row.contrato_id,
      concessionaria: row.concessionaria,
      protocolo: row.protocolo,
      estado: row.estado,
      justificativa: row.justificativa,
      observacoes: row.observacoes,
      criado_por: row.criado_por,
      criado_em: row.criado_em.toISOString(),
      atualizado_em: row.atualizado_em.toISOString(),
    };
  }

  private queryFiltrada(db: Kysely<BancoDados>, filtro: FiltroTrocasTitularidadeInput) {
    let query = db
      .selectFrom("trocas_titularidade as t")
      .innerJoin("imoveis as im", "im.id", "t.imovel_id");
    if (filtro.imovel_id) {
      query = query.where("t.imovel_id", "=", filtro.imovel_id);
    }
    if (filtro.contrato_id) {
      query = query.where("t.contrato_id", "=", filtro.contrato_id);
    }
    if (filtro.concessionaria) {
      query = query.where("t.concessionaria", "=", filtro.concessionaria);
    }
    if (filtro.estado) {
      query = query.where("t.estado", "=", filtro.estado);
    }
    return query;
  }

  async listar(filtro: FiltroTrocasTitularidadeInput): Promise<{
    dados: TrocaTitularidadeDto[];
    total: number;
    pagina: number;
    limite: number;
  }> {
    const db = this.exigirBanco();
    const base = this.queryFiltrada(db, filtro);
    const totalRow = await base.select(sql<number>`count(*)::int`.as("total")).executeTakeFirst();

    const offset = (filtro.pagina - 1) * filtro.limite;
    const rows = await base
      .select([
        "t.id",
        "t.imovel_id",
        "im.codigo as imovel_codigo",
        "t.contrato_id",
        "t.concessionaria",
        "t.protocolo",
        "t.estado",
        "t.justificativa",
        "t.observacoes",
        "t.criado_por",
        "t.criado_em",
        "t.atualizado_em",
      ])
      .orderBy("t.id", "desc")
      .limit(filtro.limite)
      .offset(offset)
      .execute();

    return {
      dados: rows.map((row) => ({
        id: row.id,
        imovel_id: row.imovel_id,
        imovel_codigo: row.imovel_codigo,
        contrato_id: row.contrato_id,
        concessionaria: row.concessionaria,
        protocolo: row.protocolo,
        estado: row.estado,
        justificativa: row.justificativa,
        observacoes: row.observacoes,
        criado_por: row.criado_por,
        criado_em: row.criado_em.toISOString(),
        atualizado_em: row.atualizado_em.toISOString(),
      })),
      total: totalRow?.total ?? 0,
      pagina: filtro.pagina,
      limite: filtro.limite,
    };
  }
}
