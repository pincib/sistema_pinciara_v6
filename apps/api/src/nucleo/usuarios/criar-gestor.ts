import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { criarBanco, fecharPool, obterUrlBancoApp } from "../../shared-kernel/banco.js";
import { registrarLog } from "../../shared-kernel/logger.js";
import { hashSenha } from "../../shared-kernel/senha.js";
import { registrarEventoAuditoria } from "../auditoria/auditoria.hash.js";

export interface DadosPrimeiroGestor {
  nome: string;
  email: string;
  senha: string;
}

export interface GestorCriado {
  id: number;
  nome: string;
  email: string;
  perfil: "gestor";
  trocar_senha: boolean;
}

export async function criarPrimeiroGestor(
  db: Kysely<BancoDados>,
  dados: DadosPrimeiroGestor,
  opcoes: { forcar?: boolean } = {},
): Promise<GestorCriado> {
  const nome = dados.nome.trim();
  const email = dados.email.trim().toLowerCase();
  const senha = dados.senha;

  if (nome.length < 2) {
    throw new Error("Nome deve ter ao menos 2 caracteres");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("E-mail inválido");
  }
  if (senha.length < 8) {
    throw new Error("Senha deve ter ao menos 8 caracteres (não existe senha padrão)");
  }

  const senhaHash = await hashSenha(senha);

  return db.transaction().execute(async (tx) => {
    const contagem = await tx
      .selectFrom("usuarios")
      .select(sql<number>`count(*)::int`.as("total"))
      .where("perfil", "=", "gestor")
      .where("ativo", "=", true)
      .where("deletado_em", "is", null)
      .executeTakeFirst();

    const jaExisteGestor = (contagem?.total ?? 0) > 0;
    if (jaExisteGestor && !opcoes.forcar) {
      throw new Error("Já existe um gestor cadastrado. Passe --forcar para criar outro.");
    }

    const emailExistente = await tx
      .selectFrom("usuarios")
      .select("id")
      .where(sql<boolean>`lower(email) = ${email}`)
      .executeTakeFirst();
    if (emailExistente) {
      throw new Error("Já existe usuário cadastrado com este e-mail");
    }

    const inserido = await tx
      .insertInto("usuarios")
      .values({
        nome,
        email,
        telefone: null,
        perfil: "gestor",
        senha_hash: senhaHash,
        ativo: true,
        trocar_senha: false,
        cor_tema: null,
        deletado_em: null,
      })
      .returning(["id", "nome", "email", "perfil", "trocar_senha"])
      .executeTakeFirstOrThrow();

    if (opcoes.forcar) {
      registrarLog({
        nivel: "warn",
        mensagem: "create_admin_forcado",
        usuario_id: inserido.id,
        detalhe: { email_destino: inserido.email },
      });
    }

    await registrarEventoAuditoria(tx, {
      usuarioId: null,
      ip: null,
      acao: "criar",
      entidade: "usuario",
      entidadeId: inserido.id,
      antes: null,
      depois: {
        id: inserido.id,
        nome: inserido.nome,
        email: inserido.email,
        perfil: "gestor",
        forcado: opcoes.forcar === true,
      },
    });

    return {
      ...inserido,
      perfil: "gestor",
    };
  });
}

export async function criarPrimeiroGestorComEnv(
  dados: DadosPrimeiroGestor,
  opcoes: { forcar?: boolean } = {},
): Promise<GestorCriado> {
  const candidatos = [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../../.env")];
  for (const caminho of candidatos) {
    if (existsSync(caminho) && typeof process.loadEnvFile === "function") {
      process.loadEnvFile(caminho);
      break;
    }
  }

  const { db, pool } = criarBanco(obterUrlBancoApp());
  try {
    return await criarPrimeiroGestor(db, dados, opcoes);
  } finally {
    await fecharPool(db, pool);
  }
}
