import { Inject, Injectable } from "@nestjs/common";
import type { CategoriaAnexo, EntidadeAnexo, StatusAnexo } from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";
import { marcarComoDeletado } from "../shared-kernel/soft-delete.js";

export interface AnexoDto {
  id: number;
  entidade_tipo: EntidadeAnexo;
  entidade_id: number;
  categoria: CategoriaAnexo;
  nome_original: string;
  mime: string;
  tamanho_bytes: number;
  sha256: string | null;
  drive_file_id: string;
  status: StatusAnexo;
  criado_por: number | null;
  criado_em: string;
  atualizado_em: string;
  deletado_em: string | null;
}

type LinhaAnexo = {
  id: number;
  entidade_tipo: EntidadeAnexo;
  entidade_id: number;
  categoria: CategoriaAnexo;
  nome_original: string;
  mime: string;
  tamanho_bytes: number;
  sha256: string | null;
  drive_file_id: string;
  status: StatusAnexo;
  criado_por: number | null;
  criado_em: Date;
  atualizado_em: Date;
  deletado_em: Date | null;
};

function mapearAnexo(l: LinhaAnexo): AnexoDto {
  return {
    id: l.id,
    entidade_tipo: l.entidade_tipo,
    entidade_id: l.entidade_id,
    categoria: l.categoria,
    nome_original: l.nome_original,
    mime: l.mime,
    tamanho_bytes: l.tamanho_bytes,
    sha256: l.sha256,
    drive_file_id: l.drive_file_id,
    status: l.status,
    criado_por: l.criado_por,
    criado_em: l.criado_em.toISOString(),
    atualizado_em: l.atualizado_em.toISOString(),
    deletado_em: l.deletado_em ? l.deletado_em.toISOString() : null,
  };
}

@Injectable()
export class AnexosRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível em AnexosRepository");
    }
    return this.db;
  }

  async listarPorEntidade(entidadeTipo: EntidadeAnexo, entidadeId: number): Promise<AnexoDto[]> {
    const rows = await this.exigirBanco()
      .selectFrom("anexos")
      .selectAll()
      .where("entidade_tipo", "=", entidadeTipo)
      .where("entidade_id", "=", entidadeId)
      .where("status", "=", "disponivel")
      .where("deletado_em", "is", null)
      .orderBy("id", "desc")
      .execute();
    return rows.map(mapearAnexo);
  }

  async buscarPorId(
    id: number,
    executor?: Kysely<BancoDados> | Transaction<BancoDados>,
    incluirDeletado = false,
  ): Promise<AnexoDto | null> {
    const db = executor ?? this.exigirBanco();
    let q = db.selectFrom("anexos").selectAll().where("id", "=", id);
    if (!incluirDeletado) {
      q = q.where("deletado_em", "is", null);
    }
    const row = await q.executeTakeFirst();
    return row ? mapearAnexo(row) : null;
  }

  async inserirSessao(
    dados: {
      entidade_tipo: EntidadeAnexo;
      entidade_id: number;
      categoria: CategoriaAnexo;
      nome_original: string;
      mime: string;
      tamanho_bytes: number;
      drive_file_id: string;
      criado_por: number | null;
    },
    tx: Transaction<BancoDados>,
  ): Promise<AnexoDto> {
    const row = await tx
      .insertInto("anexos")
      .values({
        ...dados,
        sha256: null,
        status: "pendente_confirmacao",
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return mapearAnexo(row);
  }

  async atualizarConfirmacao(
    id: number,
    dados: {
      status: StatusAnexo;
      mime?: string;
      tamanho_bytes?: number;
      sha256?: string | null;
    },
    tx: Transaction<BancoDados>,
  ): Promise<AnexoDto | null> {
    const row = await tx
      .updateTable("anexos")
      .set({
        status: dados.status,
        ...(dados.mime !== undefined ? { mime: dados.mime } : {}),
        ...(dados.tamanho_bytes !== undefined ? { tamanho_bytes: dados.tamanho_bytes } : {}),
        ...(dados.sha256 !== undefined ? { sha256: dados.sha256 } : {}),
        atualizado_em: sql`now()`,
      })
      .where("id", "=", id)
      .where("status", "=", "pendente_confirmacao")
      .returningAll()
      .executeTakeFirst();
    return row ? mapearAnexo(row) : null;
  }

  async moverParaLixeira(id: number, tx: Transaction<BancoDados>): Promise<boolean> {
    return marcarComoDeletado(tx, "anexos", id);
  }
}
