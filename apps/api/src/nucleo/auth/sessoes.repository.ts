import { createHash } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { PerfilUsuario } from "@pinciara/shared";
import type { Kysely, Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface SessaoAutenticada {
  idHash: Buffer;
  csrf: string;
  criadaEm: Date;
  expiraEm: Date;
  ultimoUsoEm: Date;
  usuario: {
    id: number;
    nome: string;
    email: string;
    telefone: string | null;
    perfil: PerfilUsuario;
    ativo: boolean;
    trocar_senha: boolean;
    cor_tema: string | null;
    criado_em: Date;
    atualizado_em: Date;
  };
}

export function hashTokenSessao(token: string): Buffer {
  return createHash("sha256").update(token, "utf8").digest();
}

type Executor = Kysely<BancoDados> | Transaction<BancoDados>;

@Injectable()
export class SessoesRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível em SessoesRepository");
    }
    return this.db;
  }

  async criar(
    dados: {
      idHash: Buffer;
      usuarioId: number;
      csrf: string;
      criadaEm: Date;
      expiraEm: Date;
      ip: string | null;
      userAgent: string | null;
    },
    executor: Executor = this.exigirBanco(),
  ): Promise<void> {
    await executor
      .insertInto("sessoes")
      .values({
        id: dados.idHash,
        usuario_id: dados.usuarioId,
        csrf: dados.csrf,
        criada_em: dados.criadaEm,
        expira_em: dados.expiraEm,
        ultimo_uso_em: dados.criadaEm,
        ip: dados.ip,
        user_agent: dados.userAgent,
        revogada_em: null,
      })
      .execute();
  }

  async buscarAtivaPorHash(
    idHash: Buffer,
    agora: Date,
    executor: Executor = this.exigirBanco(),
  ): Promise<SessaoAutenticada | null> {
    const row = await executor
      .selectFrom("sessoes")
      .innerJoin("usuarios", "usuarios.id", "sessoes.usuario_id")
      .select([
        "sessoes.id as sessao_id",
        "sessoes.csrf as sessao_csrf",
        "sessoes.criada_em as sessao_criada_em",
        "sessoes.expira_em as sessao_expira_em",
        "sessoes.ultimo_uso_em as sessao_ultimo_uso_em",
        "usuarios.id as usuario_id",
        "usuarios.nome as usuario_nome",
        "usuarios.email as usuario_email",
        "usuarios.telefone as usuario_telefone",
        "usuarios.perfil as usuario_perfil",
        "usuarios.ativo as usuario_ativo",
        "usuarios.trocar_senha as usuario_trocar_senha",
        "usuarios.cor_tema as usuario_cor_tema",
        "usuarios.criado_em as usuario_criado_em",
        "usuarios.atualizado_em as usuario_atualizado_em",
      ])
      .where("sessoes.id", "=", idHash)
      .where("sessoes.revogada_em", "is", null)
      .where("sessoes.expira_em", ">", agora)
      .where("usuarios.ativo", "=", true)
      .where("usuarios.deletado_em", "is", null)
      .executeTakeFirst();

    if (!row) {
      return null;
    }

    return {
      idHash: row.sessao_id,
      csrf: row.sessao_csrf,
      criadaEm: row.sessao_criada_em,
      expiraEm: row.sessao_expira_em,
      ultimoUsoEm: row.sessao_ultimo_uso_em,
      usuario: {
        id: row.usuario_id,
        nome: row.usuario_nome,
        email: row.usuario_email,
        telefone: row.usuario_telefone,
        perfil: row.usuario_perfil,
        ativo: row.usuario_ativo,
        trocar_senha: row.usuario_trocar_senha,
        cor_tema: row.usuario_cor_tema,
        criado_em: row.usuario_criado_em,
        atualizado_em: row.usuario_atualizado_em,
      },
    };
  }

  async atualizarUltimoUso(
    idHash: Buffer,
    agora: Date,
    executor: Executor = this.exigirBanco(),
  ): Promise<void> {
    await executor
      .updateTable("sessoes")
      .set({ ultimo_uso_em: agora })
      .where("id", "=", idHash)
      .where("revogada_em", "is", null)
      .execute();
  }

  async revogarPorHash(
    idHash: Buffer,
    agora: Date,
    executor: Executor = this.exigirBanco(),
  ): Promise<void> {
    await executor
      .updateTable("sessoes")
      .set({ revogada_em: agora })
      .where("id", "=", idHash)
      .where("revogada_em", "is", null)
      .execute();
  }

  async revogarOutrasDoUsuario(
    usuarioId: number,
    idHashManter: Buffer,
    agora: Date,
    executor: Executor = this.exigirBanco(),
  ): Promise<void> {
    await executor
      .updateTable("sessoes")
      .set({ revogada_em: agora })
      .where("usuario_id", "=", usuarioId)
      .where("id", "!=", idHashManter)
      .where("revogada_em", "is", null)
      .execute();
  }

  async revogarTodasDoUsuario(
    usuarioId: number,
    agora: Date,
    executor: Executor = this.exigirBanco(),
  ): Promise<void> {
    await executor
      .updateTable("sessoes")
      .set({ revogada_em: agora })
      .where("usuario_id", "=", usuarioId)
      .where("revogada_em", "is", null)
      .execute();
  }
}
