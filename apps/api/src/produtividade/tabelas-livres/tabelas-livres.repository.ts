import { Inject, Injectable } from "@nestjs/common";
import { type ColunaTabelaLivreInput, DominioErro } from "@pinciara/shared";
import type { Kysely, Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface TabelaLivreDto {
  id: number;
  nome: string;
  esquema: ColunaTabelaLivreInput[];
  colunas_ativas: ColunaTabelaLivreInput[];
  colunas_removidas: ColunaTabelaLivreInput[];
  imovel_id: number | null;
  criado_por: number | null;
  criado_em: string;
  atualizado_em: string;
}

export interface TabelaLivreLinhaDto {
  id: number;
  tabela_id: number;
  dados: Record<string, unknown>;
  versao: number;
  criado_por: number | null;
  criado_em: string;
  atualizado_em: string;
}

function normalizarEsquema(
  bruto: ReadonlyArray<{
    id: string;
    nome: string;
    tipo: ColunaTabelaLivreInput["tipo"];
    opcoes?: string[] | undefined;
    ativa: boolean;
  }>,
): ColunaTabelaLivreInput[] {
  return bruto.map((c) => ({
    id: c.id,
    nome: c.nome,
    tipo: c.tipo,
    opcoes: c.opcoes ?? [],
    ativa: c.ativa,
  }));
}

function mapearTabela(row: {
  id: number;
  nome: string;
  esquema: ReadonlyArray<{
    id: string;
    nome: string;
    tipo: ColunaTabelaLivreInput["tipo"];
    opcoes?: string[] | undefined;
    ativa: boolean;
  }>;
  imovel_id: number | null;
  criado_por: number | null;
  criado_em: Date;
  atualizado_em: Date;
}): TabelaLivreDto {
  const todas = normalizarEsquema(row.esquema ?? []);
  return {
    id: row.id,
    nome: row.nome,
    esquema: todas,
    colunas_ativas: todas.filter((c) => c.ativa),
    colunas_removidas: todas.filter((c) => !c.ativa),
    imovel_id: row.imovel_id,
    criado_por: row.criado_por,
    criado_em: row.criado_em.toISOString(),
    atualizado_em: row.atualizado_em.toISOString(),
  };
}

@Injectable()
export class TabelasLivresRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new DominioErro("ERRO_INTERNO", "Banco de dados indisponível");
    }
    return this.db;
  }

  async listar(): Promise<{ dados: TabelaLivreDto[] }> {
    const db = this.exigirBanco();
    const rows = await db
      .selectFrom("tabelas_livres")
      .selectAll()
      .where("deletado_em", "is", null)
      .orderBy("id", "asc")
      .execute();
    return { dados: rows.map(mapearTabela) };
  }

  async buscarPorId(
    id: number,
    executor?: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<TabelaLivreDto | null> {
    const conn = executor ?? this.exigirBanco();
    const row = await conn
      .selectFrom("tabelas_livres")
      .selectAll()
      .where("id", "=", id)
      .where("deletado_em", "is", null)
      .executeTakeFirst();
    return row ? mapearTabela(row) : null;
  }

  async listarLinhas(tabelaId: number, limite = 5_000): Promise<TabelaLivreLinhaDto[]> {
    const db = this.exigirBanco();
    const rows = await db
      .selectFrom("tabela_livre_linhas")
      .selectAll()
      .where("tabela_id", "=", tabelaId)
      .orderBy("id", "asc")
      .limit(limite)
      .execute();

    return rows.map((r) => ({
      id: r.id,
      tabela_id: r.tabela_id,
      dados: r.dados ?? {},
      versao: r.versao,
      criado_por: r.criado_por,
      criado_em: r.criado_em.toISOString(),
      atualizado_em: r.atualizado_em.toISOString(),
    }));
  }
}
