import { Inject, Injectable } from "@nestjs/common";
import type { NomeListaSistema } from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface ItemListaSistemaDto {
  id: number;
  lista: NomeListaSistema;
  codigo: string | null;
  nome: string;
  ativo: boolean;
  ordem: number;
  criado_em: string;
  atualizado_em: string;
}

type LinhaLista = {
  id: number;
  lista: NomeListaSistema;
  codigo: string | null;
  nome: string;
  ativo: boolean;
  ordem: number;
  criado_em: Date;
  atualizado_em: Date;
};

function mapearItem(linha: LinhaLista): ItemListaSistemaDto {
  return {
    id: linha.id,
    lista: linha.lista,
    codigo: linha.codigo,
    nome: linha.nome,
    ativo: linha.ativo,
    ordem: linha.ordem,
    criado_em: linha.criado_em.toISOString(),
    atualizado_em: linha.atualizado_em.toISOString(),
  };
}

@Injectable()
export class ListasRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível em ListasRepository");
    }
    return this.db;
  }

  async listar(lista: NomeListaSistema, apenasAtivos = false): Promise<ItemListaSistemaDto[]> {
    let query = this.exigirBanco()
      .selectFrom("listas_sistema")
      .selectAll()
      .where("lista", "=", lista);
    if (apenasAtivos) {
      query = query.where("ativo", "=", true);
    }
    const linhas = await query.orderBy("ordem", "asc").orderBy("id", "asc").execute();
    return linhas.map(mapearItem);
  }

  async buscarPorId(
    lista: NomeListaSistema,
    id: number,
    executor?: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<ItemListaSistemaDto | null> {
    const db = executor ?? this.exigirBanco();
    const linha = await db
      .selectFrom("listas_sistema")
      .selectAll()
      .where("lista", "=", lista)
      .where("id", "=", id)
      .executeTakeFirst();
    return linha ? mapearItem(linha) : null;
  }

  async buscarPorNome(
    lista: NomeListaSistema,
    nome: string,
    tx: Transaction<BancoDados>,
  ): Promise<ItemListaSistemaDto | null> {
    const normalizado = nome.trim().toLowerCase();
    const linha = await tx
      .selectFrom("listas_sistema")
      .selectAll()
      .where("lista", "=", lista)
      .where(sql<boolean>`lower(trim(nome)) = ${normalizado}`)
      .executeTakeFirst();
    return linha ? mapearItem(linha) : null;
  }

  async buscarPorCodigo(
    lista: NomeListaSistema,
    codigo: string,
    tx: Transaction<BancoDados>,
  ): Promise<ItemListaSistemaDto | null> {
    const linha = await tx
      .selectFrom("listas_sistema")
      .selectAll()
      .where("lista", "=", lista)
      .where("codigo", "=", codigo)
      .executeTakeFirst();
    return linha ? mapearItem(linha) : null;
  }

  async inserir(
    dados: { lista: NomeListaSistema; nome: string; codigo: string | null; ordem: number },
    tx: Transaction<BancoDados>,
  ): Promise<ItemListaSistemaDto> {
    const inserido = await tx
      .insertInto("listas_sistema")
      .values({
        lista: dados.lista,
        nome: dados.nome,
        codigo: dados.codigo,
        ordem: dados.ordem,
        ativo: true,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return mapearItem(inserido);
  }

  async atualizar(
    id: number,
    dados: { nome?: string; ativo?: boolean; ordem?: number },
    tx: Transaction<BancoDados>,
  ): Promise<ItemListaSistemaDto | null> {
    const atualizado = await tx
      .updateTable("listas_sistema")
      .set({
        ...(dados.nome !== undefined ? { nome: dados.nome } : {}),
        ...(dados.ativo !== undefined ? { ativo: dados.ativo } : {}),
        ...(dados.ordem !== undefined ? { ordem: dados.ordem } : {}),
        atualizado_em: sql`now()`,
      })
      .where("id", "=", id)
      .returningAll()
      .executeTakeFirst();
    return atualizado ? mapearItem(atualizado) : null;
  }
}
