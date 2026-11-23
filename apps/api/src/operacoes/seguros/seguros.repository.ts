import { Inject, Injectable } from "@nestjs/common";
import {
  DominioErro,
  type EstadoSeguro,
  type EstadoSinistro,
  type FiltroSegurosInput,
} from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { escaparLike } from "../../shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface SeguroSinistroDto {
  id: number;
  seguro_id: number;
  numero: string;
  data_ocorrencia: string;
  descricao: string;
  valor_reclamado_centavos: string;
  valor_indenizado_centavos: string | null;
  estado: EstadoSinistro;
  criado_em: string;
}

export interface SeguroDto {
  id: number;
  codigo: string;
  imovel_id: number;
  imovel_codigo: string;
  contrato_id: number | null;
  seguradora: string;
  apolice: string;
  vigencia_inicio: string;
  vigencia_fim: string;
  cobertura_centavos: string;
  premio_centavos: string;
  estado: EstadoSeguro;
  alerta_enviado_em: string | null;
  motivo_cancelamento: string | null;
  observacoes: string | null;
  sinistros: SeguroSinistroDto[];
  versao: number;
  criado_por: number | null;
  criado_em: string;
  atualizado_em: string;
  deletado_em: string | null;
}

export type SeguroResumoDto = Omit<SeguroDto, "sinistros">;

@Injectable()
export class SegurosRepository {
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
  ): Promise<SeguroDto | null> {
    const conn = executor ?? this.exigirBanco();
    let q = conn
      .selectFrom("seguros as s")
      .innerJoin("imoveis as im", "im.id", "s.imovel_id")
      .select([
        "s.id",
        "s.codigo",
        "s.imovel_id",
        "im.codigo as imovel_codigo",
        "s.contrato_id",
        "s.seguradora",
        "s.apolice",
        "s.vigencia_inicio",
        "s.vigencia_fim",
        "s.cobertura_centavos",
        "s.premio_centavos",
        "s.estado",
        "s.alerta_enviado_em",
        "s.motivo_cancelamento",
        "s.observacoes",
        "s.versao",
        "s.criado_por",
        "s.criado_em",
        "s.atualizado_em",
        "s.deletado_em",
      ])
      .where("s.id", "=", id);

    if (!incluirDeletado) {
      q = q.where("s.deletado_em", "is", null);
    }

    const row = await q.executeTakeFirst();
    if (!row) {
      return null;
    }

    const sinistros = await conn
      .selectFrom("seguro_sinistros")
      .selectAll()
      .where("seguro_id", "=", id)
      .orderBy("id", "asc")
      .execute();

    return {
      id: row.id,
      codigo: row.codigo,
      imovel_id: row.imovel_id,
      imovel_codigo: row.imovel_codigo,
      contrato_id: row.contrato_id,
      seguradora: row.seguradora,
      apolice: row.apolice,
      vigencia_inicio: row.vigencia_inicio,
      vigencia_fim: row.vigencia_fim,
      cobertura_centavos: String(row.cobertura_centavos),
      premio_centavos: String(row.premio_centavos),
      estado: row.estado,
      alerta_enviado_em: row.alerta_enviado_em ? row.alerta_enviado_em.toISOString() : null,
      motivo_cancelamento: row.motivo_cancelamento,
      observacoes: row.observacoes,
      sinistros: sinistros.map((sin) => ({
        id: sin.id,
        seguro_id: sin.seguro_id,
        numero: sin.numero,
        data_ocorrencia: sin.data_ocorrencia,
        descricao: sin.descricao,
        valor_reclamado_centavos: String(sin.valor_reclamado_centavos),
        valor_indenizado_centavos:
          sin.valor_indenizado_centavos !== null ? String(sin.valor_indenizado_centavos) : null,
        estado: sin.estado,
        criado_em: sin.criado_em.toISOString(),
      })),
      versao: row.versao,
      criado_por: row.criado_por,
      criado_em: row.criado_em.toISOString(),
      atualizado_em: row.atualizado_em.toISOString(),
      deletado_em: row.deletado_em ? row.deletado_em.toISOString() : null,
    };
  }

  async listar(filtro: FiltroSegurosInput): Promise<{
    dados: SeguroResumoDto[];
    total: number;
    pagina: number;
    limite: number;
  }> {
    const db = this.exigirBanco();
    const aplicarFiltros = <Q extends ReturnType<typeof db.selectFrom<"seguros as s">>>(q: Q) => {
      let query = q;
      if (filtro.lixeira) {
        query = query.where("s.deletado_em", "is not", null) as Q;
      } else {
        query = query.where("s.deletado_em", "is", null) as Q;
      }
      if (filtro.imovel_id) {
        query = query.where("s.imovel_id", "=", filtro.imovel_id) as Q;
      }
      if (filtro.contrato_id) {
        query = query.where("s.contrato_id", "=", filtro.contrato_id) as Q;
      }
      if (filtro.estado) {
        query = query.where("s.estado", "=", filtro.estado) as Q;
      }
      if (filtro.q) {
        const padrao = `%${escaparLike(filtro.q.toLowerCase())}%`;
        query = query.where((eb) =>
          eb.or([
            eb(sql<boolean>`lower(s.codigo) LIKE ${padrao} ESCAPE '\\'`, "=", true),
            eb(sql<boolean>`lower(s.seguradora) LIKE ${padrao} ESCAPE '\\'`, "=", true),
            eb(sql<boolean>`lower(s.apolice) LIKE ${padrao} ESCAPE '\\'`, "=", true),
          ]),
        ) as Q;
      }
      return query;
    };

    const totalRow = await aplicarFiltros(
      db.selectFrom("seguros as s").select(sql<number>`count(*)::int`.as("total")),
    ).executeTakeFirst();

    const offset = (filtro.pagina - 1) * filtro.limite;
    const rows = await aplicarFiltros(
      db
        .selectFrom("seguros as s")
        .innerJoin("imoveis as im", "im.id", "s.imovel_id")
        .select([
          "s.id",
          "s.codigo",
          "s.imovel_id",
          "im.codigo as imovel_codigo",
          "s.contrato_id",
          "s.seguradora",
          "s.apolice",
          "s.vigencia_inicio",
          "s.vigencia_fim",
          "s.cobertura_centavos",
          "s.premio_centavos",
          "s.estado",
          "s.alerta_enviado_em",
          "s.motivo_cancelamento",
          "s.observacoes",
          "s.versao",
          "s.criado_por",
          "s.criado_em",
          "s.atualizado_em",
          "s.deletado_em",
        ]),
    )
      .orderBy("s.vigencia_fim", "asc")
      .orderBy("s.id", "desc")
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
        seguradora: row.seguradora,
        apolice: row.apolice,
        vigencia_inicio: row.vigencia_inicio,
        vigencia_fim: row.vigencia_fim,
        cobertura_centavos: String(row.cobertura_centavos),
        premio_centavos: String(row.premio_centavos),
        estado: row.estado,
        alerta_enviado_em: row.alerta_enviado_em ? row.alerta_enviado_em.toISOString() : null,
        motivo_cancelamento: row.motivo_cancelamento,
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

  async listarAVencer(hojeIso: string, limiteIso: string): Promise<SeguroResumoDto[]> {
    const db = this.exigirBanco();
    const rows = await db
      .selectFrom("seguros as s")
      .innerJoin("imoveis as im", "im.id", "s.imovel_id")
      .select([
        "s.id",
        "s.codigo",
        "s.imovel_id",
        "im.codigo as imovel_codigo",
        "s.contrato_id",
        "s.seguradora",
        "s.apolice",
        "s.vigencia_inicio",
        "s.vigencia_fim",
        "s.cobertura_centavos",
        "s.premio_centavos",
        "s.estado",
        "s.alerta_enviado_em",
        "s.motivo_cancelamento",
        "s.observacoes",
        "s.versao",
        "s.criado_por",
        "s.criado_em",
        "s.atualizado_em",
        "s.deletado_em",
      ])
      .where("s.deletado_em", "is", null)
      .where("s.estado", "<>", "cancelado")
      .where("s.vigencia_fim", ">=", hojeIso)
      .where("s.vigencia_fim", "<=", limiteIso)
      .orderBy("s.vigencia_fim", "asc")
      .execute();

    return rows.map((row) => ({
      id: row.id,
      codigo: row.codigo,
      imovel_id: row.imovel_id,
      imovel_codigo: row.imovel_codigo,
      contrato_id: row.contrato_id,
      seguradora: row.seguradora,
      apolice: row.apolice,
      vigencia_inicio: row.vigencia_inicio,
      vigencia_fim: row.vigencia_fim,
      cobertura_centavos: String(row.cobertura_centavos),
      premio_centavos: String(row.premio_centavos),
      estado: row.estado,
      alerta_enviado_em: row.alerta_enviado_em ? row.alerta_enviado_em.toISOString() : null,
      motivo_cancelamento: row.motivo_cancelamento,
      observacoes: row.observacoes,
      versao: row.versao,
      criado_por: row.criado_por,
      criado_em: row.criado_em.toISOString(),
      atualizado_em: row.atualizado_em.toISOString(),
      deletado_em: row.deletado_em ? row.deletado_em.toISOString() : null,
    }));
  }
}
