import { Inject, Injectable } from "@nestjs/common";
import type { TipoRegistroConfigCadastro } from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface ConfiguracaoCadastroDto {
  tipo_registro: TipoRegistroConfigCadastro;
  campo: string;
  rotulo: string;
  ativo: boolean;
  obrigatorio: boolean;
  travado_prd: boolean;
  atualizado_em: string;
}

type LinhaConfig = {
  tipo_registro: TipoRegistroConfigCadastro;
  campo: string;
  rotulo: string;
  ativo: boolean;
  obrigatorio: boolean;
  travado_prd: boolean;
  atualizado_em: Date;
};

function mapearConfig(linha: LinhaConfig): ConfiguracaoCadastroDto {
  return {
    tipo_registro: linha.tipo_registro,
    campo: linha.campo,
    rotulo: linha.rotulo,
    ativo: linha.ativo,
    obrigatorio: linha.obrigatorio,
    travado_prd: linha.travado_prd,
    atualizado_em: linha.atualizado_em.toISOString(),
  };
}

@Injectable()
export class ConfiguracoesCadastrosRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível em ConfiguracoesCadastrosRepository");
    }
    return this.db;
  }

  async listar(
    tipo?: TipoRegistroConfigCadastro,
    executor?: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<ConfiguracaoCadastroDto[]> {
    const db = executor ?? this.exigirBanco();
    let query = db.selectFrom("configuracoes_cadastros").selectAll();
    if (tipo) {
      query = query.where("tipo_registro", "=", tipo);
    }
    const linhas = await query
      .orderBy("tipo_registro", "asc")
      .orderBy("travado_prd", "desc")
      .orderBy("campo", "asc")
      .execute();
    return linhas.map(mapearConfig);
  }

  async buscar(
    tipo: TipoRegistroConfigCadastro,
    campo: string,
    tx: Transaction<BancoDados>,
  ): Promise<ConfiguracaoCadastroDto | null> {
    const linha = await tx
      .selectFrom("configuracoes_cadastros")
      .selectAll()
      .where("tipo_registro", "=", tipo)
      .where("campo", "=", campo)
      .executeTakeFirst();
    return linha ? mapearConfig(linha) : null;
  }

  async atualizar(
    tipo: TipoRegistroConfigCadastro,
    campo: string,
    ativo: boolean,
    obrigatorio: boolean,
    tx: Transaction<BancoDados>,
  ): Promise<ConfiguracaoCadastroDto | null> {
    const linha = await tx
      .updateTable("configuracoes_cadastros")
      .set({
        ativo,
        obrigatorio,
        atualizado_em: sql`now()`,
      })
      .where("tipo_registro", "=", tipo)
      .where("campo", "=", campo)
      .returningAll()
      .executeTakeFirst();
    return linha ? mapearConfig(linha) : null;
  }
}
