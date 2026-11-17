import { Inject, Injectable } from "@nestjs/common";
import type { PerfilUsuario } from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface UsuarioPublico {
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
}

export interface UsuarioParaLogin extends UsuarioPublico {
  senha_hash: string;
}

const COLUNAS_PUBLICAS = [
  "id",
  "nome",
  "email",
  "telefone",
  "perfil",
  "ativo",
  "trocar_senha",
  "cor_tema",
  "criado_em",
  "atualizado_em",
] as const;

type Executor = Kysely<BancoDados> | Transaction<BancoDados>;

@Injectable()
export class UsuariosRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível em UsuariosRepository");
    }
    return this.db;
  }

  async listar(executor: Executor = this.exigirBanco()): Promise<UsuarioPublico[]> {
    return executor
      .selectFrom("usuarios")
      .select(COLUNAS_PUBLICAS)
      .where("deletado_em", "is", null)
      .orderBy("id", "asc")
      .execute();
  }

  async buscarPorId(
    id: number,
    executor: Executor = this.exigirBanco(),
  ): Promise<UsuarioPublico | undefined> {
    return executor
      .selectFrom("usuarios")
      .select(COLUNAS_PUBLICAS)
      .where("id", "=", id)
      .where("deletado_em", "is", null)
      .executeTakeFirst();
  }

  async buscarPorEmail(
    emailLower: string,
    executor: Executor = this.exigirBanco(),
  ): Promise<UsuarioPublico | undefined> {
    return executor
      .selectFrom("usuarios")
      .select(COLUNAS_PUBLICAS)
      .where(sql<boolean>`lower(email) = ${emailLower}`)
      .where("deletado_em", "is", null)
      .executeTakeFirst();
  }

  async buscarParaLoginPorEmail(
    emailLower: string,
    executor: Executor = this.exigirBanco(),
  ): Promise<UsuarioParaLogin | undefined> {
    return executor
      .selectFrom("usuarios")
      .select([...COLUNAS_PUBLICAS, "senha_hash"])
      .where(sql<boolean>`lower(email) = ${emailLower}`)
      .where("deletado_em", "is", null)
      .executeTakeFirst();
  }

  async contarGestoresAtivos(executor: Executor = this.exigirBanco()): Promise<number> {
    const res = await executor
      .selectFrom("usuarios")
      .select(sql<number>`count(*)::int`.as("total"))
      .where("perfil", "=", "gestor")
      .where("ativo", "=", true)
      .where("deletado_em", "is", null)
      .executeTakeFirst();
    return res?.total ?? 0;
  }

  async inserir(
    dados: {
      nome: string;
      email: string;
      telefone: string | null;
      perfil: PerfilUsuario;
      senha_hash: string;
      trocar_senha: boolean;
    },
    executor: Executor = this.exigirBanco(),
  ): Promise<UsuarioPublico> {
    return executor
      .insertInto("usuarios")
      .values({
        nome: dados.nome,
        email: dados.email.toLowerCase(),
        telefone: dados.telefone,
        perfil: dados.perfil,
        senha_hash: dados.senha_hash,
        ativo: true,
        trocar_senha: dados.trocar_senha,
        cor_tema: null,
        deletado_em: null,
      })
      .returning(COLUNAS_PUBLICAS)
      .executeTakeFirstOrThrow();
  }

  async atualizar(
    id: number,
    dados: { nome?: string; telefone?: string | null; perfil?: PerfilUsuario },
    executor: Executor = this.exigirBanco(),
  ): Promise<UsuarioPublico | undefined> {
    return executor
      .updateTable("usuarios")
      .set({
        ...(dados.nome !== undefined ? { nome: dados.nome } : {}),
        ...(dados.telefone !== undefined ? { telefone: dados.telefone } : {}),
        ...(dados.perfil !== undefined ? { perfil: dados.perfil } : {}),
        atualizado_em: new Date(),
      })
      .where("id", "=", id)
      .where("deletado_em", "is", null)
      .returning(COLUNAS_PUBLICAS)
      .executeTakeFirst();
  }

  async definirAtivo(
    id: number,
    ativo: boolean,
    executor: Executor = this.exigirBanco(),
  ): Promise<UsuarioPublico | undefined> {
    return executor
      .updateTable("usuarios")
      .set({ ativo, atualizado_em: new Date() })
      .where("id", "=", id)
      .where("deletado_em", "is", null)
      .returning(COLUNAS_PUBLICAS)
      .executeTakeFirst();
  }

  async atualizarSenha(
    id: number,
    senhaHash: string,
    trocarSenha: boolean,
    executor: Executor = this.exigirBanco(),
  ): Promise<UsuarioPublico | undefined> {
    return executor
      .updateTable("usuarios")
      .set({
        senha_hash: senhaHash,
        trocar_senha: trocarSenha,
        atualizado_em: new Date(),
      })
      .where("id", "=", id)
      .where("deletado_em", "is", null)
      .returning(COLUNAS_PUBLICAS)
      .executeTakeFirst();
  }
}
