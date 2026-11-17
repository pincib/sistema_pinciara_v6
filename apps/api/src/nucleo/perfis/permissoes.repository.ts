import { Inject, Injectable } from "@nestjs/common";
import type { AcaoPermissaoSistema, PerfilUsuario } from "@pinciara/shared";
import type { Kysely, Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface ItemMatrizPermissao {
  perfil: PerfilUsuario;
  modulo: string;
  acao: AcaoPermissaoSistema;
  permitido: boolean;
}

type Executor = Kysely<BancoDados> | Transaction<BancoDados>;

@Injectable()
export class PermissoesRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível em PermissoesRepository");
    }
    return this.db;
  }

  async listarTodas(executor: Executor = this.exigirBanco()): Promise<ItemMatrizPermissao[]> {
    return executor
      .selectFrom("matriz_permissoes")
      .select(["perfil", "modulo", "acao", "permitido"])
      .orderBy("modulo", "asc")
      .orderBy("perfil", "asc")
      .orderBy("acao", "asc")
      .execute();
  }

  async listarAcoesPermitidas(
    perfil: PerfilUsuario,
    modulo: string,
    executor: Executor = this.exigirBanco(),
  ): Promise<AcaoPermissaoSistema[]> {
    const linhas = await executor
      .selectFrom("matriz_permissoes")
      .select("acao")
      .where("perfil", "=", perfil)
      .where("modulo", "=", modulo)
      .where("permitido", "=", true)
      .execute();
    return linhas.map((l) => l.acao);
  }

  async gravarItens(
    itens: readonly ItemMatrizPermissao[],
    executor: Executor = this.exigirBanco(),
  ): Promise<void> {
    for (const item of itens) {
      await executor
        .insertInto("matriz_permissoes")
        .values({
          perfil: item.perfil,
          modulo: item.modulo,
          acao: item.acao,
          permitido: item.permitido,
        })
        .onConflict((oc) =>
          oc.columns(["perfil", "modulo", "acao"]).doUpdateSet({
            permitido: item.permitido,
          }),
        )
        .execute();
    }
  }
}
