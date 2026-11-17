import { Inject, Injectable } from "@nestjs/common";
import type {
  CriarIndiceEconomicoInput,
  FiltroIndicesEconomicosInput,
  IndiceReajuste,
} from "@pinciara/shared";
import type { Kysely, Selectable, Transaction } from "kysely";
import type { BancoDados, IndicesEconomicosTabela, ReajustesTabela } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface IndiceEconomicoDto {
  id: number;
  indice: IndiceReajuste;
  competencia: string;
  variacao_pb: number;
  acumulado_12m_pb: number | null;
  criado_em: string;
}

export interface ReajusteDto {
  id: number;
  contrato_id: number;
  indice: IndiceReajuste;
  competencia: string;
  data_aniversario: string;
  aluguel_anterior_centavos: string;
  variacao_indice_pb: number;
  variacao_aplicada_pb: number;
  aluguel_reajustado_centavos: string;
  deflacao_bloqueada: boolean;
  permitir_deflacao: boolean;
  criado_em: string;
}

function mapearIndice(row: Selectable<IndicesEconomicosTabela>): IndiceEconomicoDto {
  return {
    id: row.id,
    indice: row.indice,
    competencia: row.competencia,
    variacao_pb: row.variacao_pb,
    acumulado_12m_pb: row.acumulado_12m_pb,
    criado_em: row.criado_em.toISOString(),
  };
}

function mapearReajuste(row: Selectable<ReajustesTabela>): ReajusteDto {
  return {
    id: row.id,
    contrato_id: row.contrato_id,
    indice: row.indice,
    competencia: row.competencia,
    data_aniversario: row.data_aniversario,
    aluguel_anterior_centavos: row.aluguel_anterior_centavos.toString(),
    variacao_indice_pb: row.variacao_indice_pb,
    variacao_aplicada_pb: row.variacao_aplicada_pb,
    aluguel_reajustado_centavos: row.aluguel_reajustado_centavos.toString(),
    deflacao_bloqueada: row.deflacao_bloqueada,
    permitir_deflacao: row.permitir_deflacao,
    criado_em: row.criado_em.toISOString(),
  };
}

@Injectable()
export class IndicesReajustesRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível");
    }
    return this.db;
  }

  async listarIndices(filtros: FiltroIndicesEconomicosInput): Promise<IndiceEconomicoDto[]> {
    const db = this.exigirBanco();
    let q = db.selectFrom("indices_economicos").selectAll();
    if (filtros.indice) {
      q = q.where("indice", "=", filtros.indice);
    }
    if (filtros.competencia) {
      q = q.where("competencia", "=", filtros.competencia);
    }
    const rows = await q.orderBy("competencia", "desc").orderBy("indice", "asc").execute();
    return rows.map(mapearIndice);
  }

  async buscarIndicePorCompetencia(
    indice: IndiceReajuste,
    competencia: string,
    conn?: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<IndiceEconomicoDto | null> {
    const c = conn ?? this.exigirBanco();
    const row = await c
      .selectFrom("indices_economicos")
      .selectAll()
      .where("indice", "=", indice)
      .where("competencia", "=", competencia)
      .executeTakeFirst();
    return row ? mapearIndice(row) : null;
  }

  async inserirIndice(
    dados: CriarIndiceEconomicoInput & { criadoPor: number | null },
    tx: Transaction<BancoDados>,
  ): Promise<IndiceEconomicoDto> {
    const row = await tx
      .insertInto("indices_economicos")
      .values({
        indice: dados.indice,
        competencia: dados.competencia,
        variacao_pb: dados.variacao_pb,
        acumulado_12m_pb: dados.acumulado_12m_pb ?? null,
        criado_por: dados.criadoPor,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return mapearIndice(row);
  }

  async buscarReajustePorCompetencia(
    contratoId: number,
    competencia: string,
    tx: Transaction<BancoDados>,
  ): Promise<ReajusteDto | null> {
    const row = await tx
      .selectFrom("reajustes")
      .selectAll()
      .where("contrato_id", "=", contratoId)
      .where("competencia", "=", competencia)
      .executeTakeFirst();
    return row ? mapearReajuste(row) : null;
  }

  async inserirReajusteEAtualizarContrato(
    dados: {
      contratoId: number;
      indice: IndiceReajuste;
      competencia: string;
      dataAniversario: string;
      aluguelAnteriorCentavos: bigint;
      variacaoIndicePb: number;
      variacaoAplicadaPb: number;
      aluguelReajustadoCentavos: bigint;
      deflacaoBloqueada: boolean;
      permitirDeflacao: boolean;
      criadoPor: number | null;
    },
    tx: Transaction<BancoDados>,
  ): Promise<ReajusteDto> {
    const row = await tx
      .insertInto("reajustes")
      .values({
        contrato_id: dados.contratoId,
        indice: dados.indice,
        competencia: dados.competencia,
        data_aniversario: dados.dataAniversario,
        aluguel_anterior_centavos: dados.aluguelAnteriorCentavos.toString(),
        variacao_indice_pb: dados.variacaoIndicePb,
        variacao_aplicada_pb: dados.variacaoAplicadaPb,
        aluguel_reajustado_centavos: dados.aluguelReajustadoCentavos.toString(),
        deflacao_bloqueada: dados.deflacaoBloqueada,
        permitir_deflacao: dados.permitirDeflacao,
        criado_por: dados.criadoPor,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    await tx
      .updateTable("contratos")
      .set({
        aluguel_centavos: dados.aluguelReajustadoCentavos.toString(),
        indice_reajuste: dados.indice,
        atualizado_em: new Date(),
      })
      .where("id", "=", dados.contratoId)
      .executeTakeFirstOrThrow();

    return mapearReajuste(row);
  }

  async listarContratosParaProjecao() {
    const db = this.exigirBanco();
    return db
      .selectFrom("contratos as c")
      .innerJoin("imoveis as i", "i.id", "c.imovel_id")
      .select([
        "c.id as contrato_id",
        "c.codigo as contrato_codigo",
        "c.status",
        "c.data_base",
        "c.fim",
        "c.aluguel_centavos",
        "c.indice_reajuste",
        "i.codigo as imovel_codigo",
      ])
      .where("c.deletado_em", "is", null)
      .where("c.status", "in", ["ativo", "em_renovacao"])
      .orderBy("c.id", "asc")
      .execute();
  }
}
