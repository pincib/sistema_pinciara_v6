import { Inject, Injectable } from "@nestjs/common";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";
import { RELOGIO_TOKEN, type Relogio } from "../shared-kernel/relogio.js";

const DIAS_RETENCAO_SESSOES = 30;
const DIAS_RETENCAO_CSV_IMPORTACAO = 7;
const MS_POR_DIA = 24 * 3600 * 1000;

@Injectable()
export class RetencaoLgpdService {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
  ) {}

  async executarJobCron(): Promise<{
    sessoesRemovidas: number;
    lotesImportacaoLimpos: number;
  }> {
    if (!this.db) {
      return { sessoesRemovidas: 0, lotesImportacaoLimpos: 0 };
    }
    const agora = this.relogio.agora();
    const corteSessoes = new Date(agora.getTime() - DIAS_RETENCAO_SESSOES * MS_POR_DIA);
    const corteLotes = new Date(agora.getTime() - DIAS_RETENCAO_CSV_IMPORTACAO * MS_POR_DIA);

    const resSessoes = await this.db
      .deleteFrom("sessoes")
      .where((eb) =>
        eb.or([
          eb("expira_em", "<", corteSessoes),
          eb.and([eb("revogada_em", "is not", null), eb("revogada_em", "<", corteSessoes)]),
        ]),
      )
      .executeTakeFirst();

    const resLotes = await this.db
      .updateTable("lotes_importacao")
      .set({
        linhas: sql`'[]'::jsonb`,
        atualizado_em: agora,
      })
      .where("status", "in", ["gravado", "desfeito"])
      .where("atualizado_em", "<", corteLotes)
      .where(sql<boolean>`jsonb_array_length(linhas) > 0`)
      .executeTakeFirst();

    return {
      sessoesRemovidas: Number.parseInt(String(resSessoes.numDeletedRows ?? 0n), 10),
      lotesImportacaoLimpos: Number.parseInt(String(resLotes.numUpdatedRows ?? 0n), 10),
    };
  }
}
