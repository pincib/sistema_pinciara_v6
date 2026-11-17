import { createHash } from "node:crypto";
import { type AcaoAuditoria, sanitizarParaAuditoria } from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";

export const HASH_GENESIS_AUDITORIA = "0".repeat(64);

export interface EventoAuditoriaEntrada {
  usuarioId?: number | null | undefined;
  ip?: string | null | undefined;
  acao: AcaoAuditoria;
  entidade: string;
  entidadeId?: string | number | null | undefined;
  antes?: unknown;
  depois?: unknown;
  criadoEm?: Date | undefined;
}

export interface ResultadoVerificacaoAuditoria {
  integra: boolean;
  total: number;
  primeiroErroId?: bigint | undefined;
  motivo?: string | undefined;
}

function ordenarJsonDeterministico(valor: unknown): unknown {
  if (valor === null || valor === undefined) {
    return null;
  }
  if (valor instanceof Date) {
    return valor.toISOString();
  }
  if (typeof valor === "bigint") {
    return valor.toString();
  }
  if (Array.isArray(valor)) {
    return valor.map((item) => ordenarJsonDeterministico(item));
  }
  if (typeof valor === "object") {
    const entrada = valor as Record<string, unknown>;
    const chaves = Object.keys(entrada).sort();
    const ordenado: Record<string, unknown> = {};
    for (const chave of chaves) {
      const item = entrada[chave];
      if (item !== undefined) {
        ordenado[chave] = ordenarJsonDeterministico(item);
      }
    }
    return ordenado;
  }
  return valor;
}

function normalizarSnapshotJson(valor: unknown): unknown {
  if (valor === undefined || valor === null) {
    return null;
  }
  const sanitizado = sanitizarParaAuditoria(valor);
  const serializado = JSON.stringify(ordenarJsonDeterministico(sanitizado));
  return JSON.parse(serializado) as unknown;
}

export function montarPayloadCanonicoAuditoria(dados: {
  criadoEm: Date;
  usuarioId: number | null;
  ip: string | null;
  acao: AcaoAuditoria;
  entidade: string;
  entidadeId: string | null;
  antes: unknown;
  depois: unknown;
}): string {
  return JSON.stringify({
    criado_em: dados.criadoEm.toISOString(),
    usuario_id: dados.usuarioId,
    ip: dados.ip,
    acao: dados.acao,
    entidade: dados.entidade,
    entidade_id: dados.entidadeId,
    antes: ordenarJsonDeterministico(dados.antes),
    depois: ordenarJsonDeterministico(dados.depois),
  });
}

export function calcularHashAuditoria(hashAnterior: string, payloadCanonico: string): string {
  return createHash("sha256").update(`${hashAnterior}${payloadCanonico}`, "utf8").digest("hex");
}

async function gravarNaTransacao(
  tx: Transaction<BancoDados>,
  evento: EventoAuditoriaEntrada,
): Promise<void> {
  await sql`SELECT pg_advisory_xact_lock(hashtext('public.auditoria'))`.execute(tx);

  const ultimo = await tx
    .selectFrom("auditoria")
    .select("hash")
    .orderBy("id", "desc")
    .limit(1)
    .executeTakeFirst();

  const hashAnterior = ultimo?.hash ?? HASH_GENESIS_AUDITORIA;
  const criadoEm = evento.criadoEm ?? new Date();
  const usuarioId = evento.usuarioId ?? null;
  const ip = evento.ip ?? null;
  const entidadeId =
    evento.entidadeId !== undefined && evento.entidadeId !== null
      ? String(evento.entidadeId)
      : null;

  const antesNormalizado = normalizarSnapshotJson(evento.antes);
  const depoisNormalizado = normalizarSnapshotJson(evento.depois);

  const payloadCanonico = montarPayloadCanonicoAuditoria({
    criadoEm,
    usuarioId,
    ip,
    acao: evento.acao,
    entidade: evento.entidade,
    entidadeId,
    antes: antesNormalizado,
    depois: depoisNormalizado,
  });

  const hash = calcularHashAuditoria(hashAnterior, payloadCanonico);

  await tx
    .insertInto("auditoria")
    .values({
      criado_em: criadoEm,
      usuario_id: usuarioId,
      ip,
      acao: evento.acao,
      entidade: evento.entidade,
      entidade_id: entidadeId,
      antes: antesNormalizado === null ? null : JSON.stringify(antesNormalizado),
      depois: depoisNormalizado === null ? null : JSON.stringify(depoisNormalizado),
      hash_anterior: hashAnterior,
      hash,
    })
    .execute();
}

export async function registrarEventoAuditoria(
  executor: Kysely<BancoDados> | Transaction<BancoDados>,
  evento: EventoAuditoriaEntrada,
): Promise<void> {
  if (executor.isTransaction) {
    await gravarNaTransacao(executor as Transaction<BancoDados>, evento);
    return;
  }
  await executor.transaction().execute(async (tx) => {
    await gravarNaTransacao(tx, evento);
  });
}

export async function verificarCadeiaAuditoria(
  db: Kysely<BancoDados>,
): Promise<ResultadoVerificacaoAuditoria> {
  const tamanhoLote = 500;
  let ultimoId = 0n;
  let total = 0;
  let hashAnteriorEsperado = HASH_GENESIS_AUDITORIA;

  for (;;) {
    const linhas = await db
      .selectFrom("auditoria")
      .selectAll()
      .where("id", ">", ultimoId)
      .orderBy("id", "asc")
      .limit(tamanhoLote)
      .execute();

    if (linhas.length === 0) {
      break;
    }

    for (const linha of linhas) {
      total += 1;
      if (linha.hash_anterior !== hashAnteriorEsperado) {
        return {
          integra: false,
          total,
          primeiroErroId: linha.id,
          motivo: "hash_anterior divergente da cadeia",
        };
      }

      const payload = montarPayloadCanonicoAuditoria({
        criadoEm: linha.criado_em,
        usuarioId: linha.usuario_id,
        ip: linha.ip,
        acao: linha.acao,
        entidade: linha.entidade,
        entidadeId: linha.entidade_id,
        antes: linha.antes,
        depois: linha.depois,
      });

      const hashRecalculado = calcularHashAuditoria(linha.hash_anterior, payload);
      if (hashRecalculado !== linha.hash) {
        return {
          integra: false,
          total,
          primeiroErroId: linha.id,
          motivo: "hash recalculado diverge do gravado",
        };
      }

      hashAnteriorEsperado = linha.hash;
      ultimoId = linha.id;
    }
  }

  return { integra: true, total };
}
