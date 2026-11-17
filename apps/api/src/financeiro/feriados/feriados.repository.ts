import { Inject, Injectable } from "@nestjs/common";
import type { TipoFeriado } from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface FeriadoDto {
  data: string;
  descricao: string;
  tipo: TipoFeriado;
}

@Injectable()
export class FeriadosRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível");
    }
    return this.db;
  }

  async listar(
    ano?: number,
    conn?: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<FeriadoDto[]> {
    const c = conn ?? this.exigirBanco();
    let q = c.selectFrom("feriados").selectAll();
    if (ano !== undefined) {
      const inicio = `${ano}-01-01`;
      const fim = `${ano}-12-31`;
      q = q.where("data", ">=", inicio).where("data", "<=", fim);
    }
    return q.orderBy("data", "asc").execute();
  }

  async listarDatasIntervalo(
    inicioIso: string,
    fimIso: string,
    conn?: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<Set<string>> {
    const c = conn ?? this.exigirBanco();
    const rows = await c
      .selectFrom("feriados")
      .select("data")
      .where("data", ">=", inicioIso)
      .where("data", "<=", fimIso)
      .execute();
    return new Set(rows.map((r) => r.data));
  }

  async substituirOuAtualizar(
    ano: number | undefined,
    feriados: readonly FeriadoDto[],
    tx: Transaction<BancoDados>,
  ): Promise<FeriadoDto[]> {
    if (ano !== undefined) {
      await tx
        .deleteFrom("feriados")
        .where("data", ">=", `${ano}-01-01`)
        .where("data", "<=", `${ano}-12-31`)
        .execute();
    }

    for (const f of feriados) {
      await sql`
        INSERT INTO public.feriados (data, descricao, tipo)
        VALUES (${f.data}, ${f.descricao}, ${f.tipo})
        ON CONFLICT (data) DO UPDATE SET
          descricao = EXCLUDED.descricao,
          tipo = EXCLUDED.tipo
      `.execute(tx);
    }

    return this.listar(ano, tx);
  }
}
