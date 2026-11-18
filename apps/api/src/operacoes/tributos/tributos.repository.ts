import { Inject, Injectable } from "@nestjs/common";
import {
  DominioErro,
  type FiltroTributosInput,
  type RelatorioTributosQueryInput,
  type TipoTributoImovel,
} from "@pinciara/shared";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface TributoDto {
  id: number;
  imovel_id: number;
  imovel_codigo: string;
  tipo: TipoTributoImovel;
  exercicio: number;
  numero_cota: number;
  competencia: string;
  valor_centavos: string;
  vencimento: string;
  pago_em: string | null;
  comprovante_anexo_id: number | null;
  observacoes: string | null;
  criado_por: number | null;
  criado_em: string;
  atualizado_em: string;
}

@Injectable()
export class TributosRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new DominioErro("ERRO_INTERNO", "Banco de dados indisponível");
    }
    return this.db;
  }

  private queryFiltrada(db: Kysely<BancoDados>, filtro: RelatorioTributosQueryInput) {
    let query = db
      .selectFrom("tributos_imovel as t")
      .innerJoin("imoveis as im", "im.id", "t.imovel_id");
    if (filtro.imovel_id) {
      query = query.where("t.imovel_id", "=", filtro.imovel_id);
    }
    if (filtro.tipo) {
      query = query.where("t.tipo", "=", filtro.tipo);
    }
    if (filtro.exercicio) {
      query = query.where("t.exercicio", "=", filtro.exercicio);
    }
    if (filtro.competencia) {
      query = query.where("t.competencia", "=", filtro.competencia);
    }
    return query;
  }

  async listar(filtro: FiltroTributosInput): Promise<{
    dados: TributoDto[];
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
        "t.tipo",
        "t.exercicio",
        "t.numero_cota",
        "t.competencia",
        "t.valor_centavos",
        "t.vencimento",
        "t.pago_em",
        "t.comprovante_anexo_id",
        "t.observacoes",
        "t.criado_por",
        "t.criado_em",
        "t.atualizado_em",
      ])
      .orderBy("t.exercicio", "desc")
      .orderBy("t.numero_cota", "asc")
      .orderBy("t.id", "desc")
      .limit(filtro.limite)
      .offset(offset)
      .execute();

    return {
      dados: rows.map((r) => ({
        id: r.id,
        imovel_id: r.imovel_id,
        imovel_codigo: r.imovel_codigo,
        tipo: r.tipo,
        exercicio: r.exercicio,
        numero_cota: r.numero_cota,
        competencia: r.competencia,
        valor_centavos: String(r.valor_centavos),
        vencimento: r.vencimento,
        pago_em: r.pago_em,
        comprovante_anexo_id: r.comprovante_anexo_id,
        observacoes: r.observacoes,
        criado_por: r.criado_por,
        criado_em: r.criado_em.toISOString(),
        atualizado_em: r.atualizado_em.toISOString(),
      })),
      total: totalRow?.total ?? 0,
      pagina: filtro.pagina,
      limite: filtro.limite,
    };
  }

  async listarParaRelatorio(filtro: RelatorioTributosQueryInput): Promise<TributoDto[]> {
    const res = await this.listar({ ...filtro, pagina: 1, limite: 5000 });
    return res.dados;
  }
}
