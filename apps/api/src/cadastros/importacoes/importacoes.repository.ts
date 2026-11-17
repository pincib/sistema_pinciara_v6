import { Inject, Injectable } from "@nestjs/common";
import type { EntidadeImportacao, StatusLoteImportacao } from "@pinciara/shared";
import { type Kysely, type Selectable, sql, type Transaction } from "kysely";
import type { BancoDados, LotesImportacaoTabela } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface ErroLinhaImportacao {
  linha: number;
  erros: Record<string, string>;
}

export interface LoteImportacaoItemDto {
  entidade: EntidadeImportacao;
  entidade_id: number;
  versao_gravada: number;
}

export interface LoteImportacaoRegistro {
  uuid: string;
  entidade: EntidadeImportacao;
  nome_arquivo: string;
  sha256: string;
  status: StatusLoteImportacao;
  separador: ";" | ",";
  colunas: string[];
  linhas: Array<Record<string, string>>;
  mapeamento: Record<string, string>;
  erros: ErroLinhaImportacao[];
  itens: LoteImportacaoItemDto[];
  criado_em: string;
  atualizado_em: string;
  desfeito_em: string | null;
}

export interface EstadoAtualItemImportado {
  id: number;
  codigo: string;
  versao: number;
  pendente: boolean;
  deletado_em: Date | null;
}

function asStringArray(val: unknown): string[] {
  return Array.isArray(val) ? val.filter((v): v is string => typeof v === "string") : [];
}

function asRowsArray(val: unknown): Array<Record<string, string>> {
  return Array.isArray(val) ? (val as Array<Record<string, string>>) : [];
}

function asStringRecord(val: unknown): Record<string, string> {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, string>)
    : {};
}

function asErrosArray(val: unknown): ErroLinhaImportacao[] {
  return Array.isArray(val) ? (val as ErroLinhaImportacao[]) : [];
}

@Injectable()
export class ImportacoesRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível");
    }
    return this.db;
  }

  private mapearLote(
    row: Selectable<LotesImportacaoTabela>,
    itens: LoteImportacaoItemDto[],
  ): LoteImportacaoRegistro {
    return {
      uuid: row.uuid,
      entidade: row.entidade,
      nome_arquivo: row.nome_arquivo,
      sha256: row.sha256,
      status: row.status,
      separador: row.separador,
      colunas: asStringArray(row.colunas),
      linhas: asRowsArray(row.linhas),
      mapeamento: asStringRecord(row.mapeamento),
      erros: asErrosArray(row.erros_validacao),
      itens,
      criado_em: row.criado_em.toISOString(),
      atualizado_em: row.atualizado_em.toISOString(),
      desfeito_em: row.desfeito_em ? row.desfeito_em.toISOString() : null,
    };
  }

  async buscarAtivoPorSha256(
    entidade: EntidadeImportacao,
    sha256: string,
    conn?: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<string | null> {
    const c = conn ?? this.exigirBanco();
    const row = await c
      .selectFrom("lotes_importacao")
      .select("uuid")
      .where("entidade", "=", entidade)
      .where("sha256", "=", sha256)
      .where("status", "<>", "desfeito")
      .executeTakeFirst();
    return row?.uuid ?? null;
  }

  async criarLote(
    dados: {
      entidade: EntidadeImportacao;
      nome_arquivo: string;
      sha256: string;
      separador: ";" | ",";
      colunas: string[];
      linhas: Array<Record<string, string>>;
      criadoPor: number | null;
    },
    tx: Transaction<BancoDados>,
  ): Promise<LoteImportacaoRegistro> {
    const row = await tx
      .insertInto("lotes_importacao")
      .values({
        entidade: dados.entidade,
        nome_arquivo: dados.nome_arquivo,
        sha256: dados.sha256,
        status: "mapear",
        separador: dados.separador,
        colunas: JSON.stringify(dados.colunas),
        linhas: JSON.stringify(dados.linhas),
        mapeamento: JSON.stringify({}),
        erros_validacao: JSON.stringify([]),
        criado_por: dados.criadoPor,
        desfeito_em: null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return this.mapearLote(row, []);
  }

  async buscarPorUuid(
    uuid: string,
    conn?: Kysely<BancoDados> | Transaction<BancoDados>,
    opcoes: { travar?: boolean } = {},
  ): Promise<LoteImportacaoRegistro | null> {
    const c = conn ?? this.exigirBanco();
    let q = c.selectFrom("lotes_importacao").selectAll().where("uuid", "=", uuid);
    if (opcoes.travar) {
      q = q.forUpdate();
    }
    const row = await q.executeTakeFirst();
    if (!row) {
      return null;
    }

    const itens = await c
      .selectFrom("lotes_importacao_itens")
      .select(["entidade", "entidade_id", "versao_gravada"])
      .where("lote_uuid", "=", uuid)
      .orderBy("entidade_id", "asc")
      .execute();

    return this.mapearLote(row, itens);
  }

  async salvarMapeamento(
    uuid: string,
    mapeamento: Record<string, string>,
    tx: Transaction<BancoDados>,
  ): Promise<LoteImportacaoRegistro | null> {
    await tx
      .updateTable("lotes_importacao")
      .set({
        mapeamento: JSON.stringify(mapeamento),
        status: "mapear",
        erros_validacao: JSON.stringify([]),
        atualizado_em: new Date(),
      })
      .where("uuid", "=", uuid)
      .executeTakeFirst();

    return this.buscarPorUuid(uuid, tx);
  }

  async salvarResultadoValidacao(
    uuid: string,
    status: "validado" | "validado_com_erros",
    erros: ErroLinhaImportacao[],
    tx: Transaction<BancoDados>,
  ): Promise<void> {
    await tx
      .updateTable("lotes_importacao")
      .set({
        status,
        erros_validacao: JSON.stringify(erros),
        atualizado_em: new Date(),
      })
      .where("uuid", "=", uuid)
      .executeTakeFirst();
  }

  async registrarItensGravados(
    uuid: string,
    itens: readonly LoteImportacaoItemDto[],
    tx: Transaction<BancoDados>,
  ): Promise<void> {
    if (itens.length > 0) {
      await tx
        .insertInto("lotes_importacao_itens")
        .values(
          itens.map((i) => ({
            lote_uuid: uuid,
            entidade: i.entidade,
            entidade_id: i.entidade_id,
            versao_gravada: i.versao_gravada,
          })),
        )
        .execute();
    }

    await tx
      .updateTable("lotes_importacao")
      .set({
        status: "gravado",
        atualizado_em: new Date(),
      })
      .where("uuid", "=", uuid)
      .executeTakeFirst();
  }

  async marcarDesfeito(uuid: string, tx: Transaction<BancoDados>): Promise<void> {
    const agora = new Date();
    await tx
      .updateTable("lotes_importacao")
      .set({
        status: "desfeito",
        desfeito_em: agora,
        atualizado_em: agora,
      })
      .where("uuid", "=", uuid)
      .executeTakeFirst();
  }

  async buscarEstadoAtualItem(
    entidade: EntidadeImportacao,
    entidadeId: number,
    tx: Transaction<BancoDados>,
  ): Promise<EstadoAtualItemImportado | null> {
    if (entidade === "pessoa") {
      return (
        (await tx
          .selectFrom("pessoas")
          .select(["id", "codigo", "versao", "pendente", "deletado_em"])
          .where("id", "=", entidadeId)
          .executeTakeFirst()) ?? null
      );
    }
    if (entidade === "imovel") {
      return (
        (await tx
          .selectFrom("imoveis")
          .select(["id", "codigo", "versao", "pendente", "deletado_em"])
          .where("id", "=", entidadeId)
          .executeTakeFirst()) ?? null
      );
    }
    return null;
  }

  async excluirItemDefinitivamente(
    entidade: EntidadeImportacao,
    entidadeId: number,
    versaoGravada: number,
    tx: Transaction<BancoDados>,
  ): Promise<void> {
    if (entidade === "pessoa") {
      await tx
        .deleteFrom("pessoas")
        .where("id", "=", entidadeId)
        .where("versao", "=", versaoGravada)
        .executeTakeFirst();
      return;
    }
    if (entidade === "imovel") {
      await tx
        .deleteFrom("imoveis")
        .where("id", "=", entidadeId)
        .where("versao", "=", versaoGravada)
        .executeTakeFirst();
    }
  }

  async tabelaExiste(nomeTabela: string, conn?: Transaction<BancoDados>): Promise<boolean> {
    const c = conn ?? this.exigirBanco();
    const res = await sql<{ reg: string | null }>`
      SELECT to_regclass(${`public.${nomeTabela}`})::text AS reg
    `.execute(c);
    return res.rows[0]?.reg !== null;
  }
}
