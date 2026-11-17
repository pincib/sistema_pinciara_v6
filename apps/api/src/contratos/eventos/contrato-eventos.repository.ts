import { Inject, Injectable } from "@nestjs/common";
import type { TipoEventoContrato } from "@pinciara/shared";
import type { Kysely, Selectable, Transaction } from "kysely";
import type { BancoDados, ContratoEventosTabela } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface ContratoEventoDto {
  id: string;
  contrato_id: number;
  tipo: TipoEventoContrato;
  data_evento: string;
  payload: Record<string, unknown>;
  criado_por: number | null;
  criado_em: string;
}

function mapearEvento(row: Selectable<ContratoEventosTabela>): ContratoEventoDto {
  return {
    id: row.id.toString(),
    contrato_id: row.contrato_id,
    tipo: row.tipo,
    data_evento: row.data_evento,
    payload:
      row.payload && typeof row.payload === "object" && !Array.isArray(row.payload)
        ? (row.payload as Record<string, unknown>)
        : {},
    criado_por: row.criado_por,
    criado_em: row.criado_em.toISOString(),
  };
}

@Injectable()
export class ContratoEventosRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível");
    }
    return this.db;
  }

  async registrarEvento(
    tx: Transaction<BancoDados>,
    dados: {
      contratoId: number;
      tipo: TipoEventoContrato;
      dataEvento: string;
      payload: Record<string, unknown>;
      criadoPor: number | null;
    },
  ): Promise<ContratoEventoDto> {
    const row = await tx
      .insertInto("contrato_eventos")
      .values({
        contrato_id: dados.contratoId,
        tipo: dados.tipo,
        data_evento: dados.dataEvento,
        payload: JSON.stringify(dados.payload),
        criado_por: dados.criadoPor,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return mapearEvento(row);
  }

  async listarPorContrato(contratoId: number): Promise<ContratoEventoDto[]> {
    const db = this.exigirBanco();
    const rows = await db
      .selectFrom("contrato_eventos")
      .selectAll()
      .where("contrato_id", "=", contratoId)
      .orderBy("id", "asc")
      .execute();
    return rows.map(mapearEvento);
  }
}
