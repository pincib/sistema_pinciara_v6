import { createHash } from "node:crypto";
import type { TipoRazao } from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";

export const HASH_GENESIS_RAZAO = "0".repeat(64);

export interface LancamentoRazaoEntrada {
  data: string;
  competencia: string;
  tipo: TipoRazao;
  categoria: string;
  valor_centavos: bigint;
  referencia_tipo?: string | null | undefined;
  referencia_id?: bigint | null | undefined;
  descricao?: string | null | undefined;
  criadoEm?: Date | undefined;
}

export interface RegistroRazaoDto {
  id: string;
  seq: string;
  data: string;
  competencia: string;
  tipo: TipoRazao;
  categoria: string;
  valor_centavos: string;
  saldo_acumulado_centavos: string;
  referencia_tipo: string | null;
  referencia_id: string | null;
  descricao: string | null;
  criado_em: string;
  hash_anterior: string;
  hash: string;
}

export interface ResultadoVerificacaoRazao {
  integra: boolean;
  total: number;
  saldo_final_centavos: string;
  primeiroErroSeq?: string | undefined;
  motivo?: string | undefined;
}

export function montarPayloadCanonicoRazao(dados: {
  seq: bigint;
  data: string;
  competencia: string;
  tipo: string;
  categoria: string;
  valor_centavos: bigint;
  saldo_acumulado_centavos: bigint;
  criado_em: Date;
  hash_anterior: string;
}): string {
  return [
    dados.seq.toString(),
    dados.data,
    dados.competencia,
    dados.tipo,
    dados.categoria,
    dados.valor_centavos.toString(),
    dados.saldo_acumulado_centavos.toString(),
    dados.criado_em.toISOString(),
    dados.hash_anterior,
  ].join("|");
}

export function calcularHashRazao(payloadCanonico: string): string {
  return createHash("sha256").update(payloadCanonico, "utf8").digest("hex");
}

export async function registrarLancamentoRazao(
  tx: Transaction<BancoDados>,
  entrada: LancamentoRazaoEntrada,
): Promise<RegistroRazaoDto> {
  await sql`SELECT pg_advisory_xact_lock(hashtext('public.razao'))`.execute(tx);

  const ultimo = await tx
    .selectFrom("razao")
    .select(["seq", "saldo_acumulado_centavos", "hash"])
    .orderBy("seq", "desc")
    .limit(1)
    .executeTakeFirst();

  const seq = ultimo ? BigInt(ultimo.seq) + 1n : 1n;
  const saldoAnterior = ultimo ? BigInt(ultimo.saldo_acumulado_centavos) : 0n;
  const saldoAcumulado = saldoAnterior + entrada.valor_centavos;
  const hashAnterior = ultimo ? ultimo.hash : HASH_GENESIS_RAZAO;
  const criadoEm = new Date((entrada.criadoEm ?? new Date()).getTime());

  const hash = calcularHashRazao(
    montarPayloadCanonicoRazao({
      seq,
      data: entrada.data,
      competencia: entrada.competencia,
      tipo: entrada.tipo,
      categoria: entrada.categoria,
      valor_centavos: entrada.valor_centavos,
      saldo_acumulado_centavos: saldoAcumulado,
      criado_em: criadoEm,
      hash_anterior: hashAnterior,
    }),
  );

  const inserido = await tx
    .insertInto("razao")
    .values({
      seq: seq.toString(),
      data: entrada.data,
      competencia: entrada.competencia,
      tipo: entrada.tipo,
      categoria: entrada.categoria,
      valor_centavos: entrada.valor_centavos.toString(),
      saldo_acumulado_centavos: saldoAcumulado.toString(),
      referencia_tipo: entrada.referencia_tipo ?? null,
      referencia_id:
        entrada.referencia_id !== undefined && entrada.referencia_id !== null
          ? entrada.referencia_id.toString()
          : null,
      descricao: entrada.descricao ?? null,
      criado_em: criadoEm,
      hash_anterior: hashAnterior,
      hash,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return {
    id: inserido.id.toString(),
    seq: inserido.seq.toString(),
    data: inserido.data,
    competencia: inserido.competencia,
    tipo: inserido.tipo as TipoRazao,
    categoria: inserido.categoria,
    valor_centavos: inserido.valor_centavos.toString(),
    saldo_acumulado_centavos: inserido.saldo_acumulado_centavos.toString(),
    referencia_tipo: inserido.referencia_tipo,
    referencia_id: inserido.referencia_id !== null ? inserido.referencia_id.toString() : null,
    descricao: inserido.descricao,
    criado_em: inserido.criado_em.toISOString(),
    hash_anterior: inserido.hash_anterior,
    hash: inserido.hash,
  };
}

export async function verificarCadeiaRazao(
  db: Kysely<BancoDados>,
  tamanhoLote = 1000,
): Promise<ResultadoVerificacaoRazao> {
  const loteEfetivo = Math.max(1, Math.trunc(tamanhoLote));
  let ultimoSeq = 0n;
  let totalVerificados = 0;
  let seqEsperado = 1n;
  let hashAnteriorEsperado = HASH_GENESIS_RAZAO;
  let saldoCorrente = 0n;

  while (true) {
    const registros = await db
      .selectFrom("razao")
      .selectAll()
      .where("seq", ">", ultimoSeq)
      .orderBy("seq", "asc")
      .limit(loteEfetivo)
      .execute();

    if (registros.length === 0) {
      break;
    }

    for (const reg of registros) {
      totalVerificados += 1;
      const seqAtual = BigInt(reg.seq);
      if (seqAtual !== seqEsperado) {
        return {
          integra: false,
          total: totalVerificados,
          saldo_final_centavos: saldoCorrente.toString(),
          primeiroErroSeq: seqAtual.toString(),
          motivo: `Sequência esperada ${seqEsperado}, encontrada ${seqAtual}`,
        };
      }

      if (reg.hash_anterior !== hashAnteriorEsperado) {
        return {
          integra: false,
          total: totalVerificados,
          saldo_final_centavos: saldoCorrente.toString(),
          primeiroErroSeq: seqAtual.toString(),
          motivo: "hash_anterior divergente do lançamento anterior",
        };
      }

      const valorAtual = BigInt(reg.valor_centavos);
      const saldoCalculado = saldoCorrente + valorAtual;
      if (BigInt(reg.saldo_acumulado_centavos) !== saldoCalculado) {
        return {
          integra: false,
          total: totalVerificados,
          saldo_final_centavos: saldoCorrente.toString(),
          primeiroErroSeq: seqAtual.toString(),
          motivo: "saldo_acumulado_centavos divergente da soma acumulada",
        };
      }

      const hashEsperado = calcularHashRazao(
        montarPayloadCanonicoRazao({
          seq: seqAtual,
          data: reg.data,
          competencia: reg.competencia,
          tipo: reg.tipo,
          categoria: reg.categoria,
          valor_centavos: valorAtual,
          saldo_acumulado_centavos: saldoCalculado,
          criado_em: reg.criado_em,
          hash_anterior: reg.hash_anterior,
        }),
      );

      if (reg.hash !== hashEsperado) {
        return {
          integra: false,
          total: totalVerificados,
          saldo_final_centavos: saldoCorrente.toString(),
          primeiroErroSeq: seqAtual.toString(),
          motivo: "hash divergente do conteúdo calculado",
        };
      }

      seqEsperado += 1n;
      hashAnteriorEsperado = reg.hash;
      saldoCorrente = saldoCalculado;
      ultimoSeq = seqAtual;
    }

    if (registros.length < loteEfetivo) {
      break;
    }
  }

  return {
    integra: true,
    total: totalVerificados,
    saldo_final_centavos: saldoCorrente.toString(),
  };
}
