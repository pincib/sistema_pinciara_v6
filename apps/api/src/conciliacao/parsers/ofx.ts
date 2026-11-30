import { DominioErro } from "@pinciara/shared";
import type { RegistroExtratoParseado } from "./tipos.js";

export const MAX_TRANSACOES_EXTRATO = 10_000;

function extrairTagOfx(bloco: string, tag: string): string | null {
  const regex = new RegExp(`<${tag}>([^<\\r\\n]+)`, "i");
  const m = bloco.match(regex);
  return m?.[1]?.trim() ?? null;
}

function parsearDataOfx(dt: string | null): string | null {
  if (!dt) return null;
  const m = dt.match(/^(\d{4})(\d{2})(\d{2})/);
  if (!m) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function parsearCentavosOfx(valorTexto: string | null): {
  sinal: -1 | 1;
  absolutoCentavos: bigint;
} {
  if (!valorTexto) return { sinal: 1, absolutoCentavos: 0n };
  const limpo = valorTexto.trim();
  const m = limpo.match(/^([+-]?)(\d+)(?:[.,](\d+))?$/);
  if (!m) return { sinal: 1, absolutoCentavos: 0n };
  const sinal = m[1] === "-" ? -1 : 1;
  const inteiro = BigInt(m[2] ?? "0");
  const fracRaw = (m[3] ?? "").padEnd(2, "0").slice(0, 2);
  const fracao = BigInt(fracRaw || "0");
  return { sinal, absolutoCentavos: inteiro * 100n + fracao };
}

/**
 * Parser OFX (SGML ou XML): extrai transações `<STMTTRN>`.
 * Somente transações `CREDIT` com valor > 0 são candidatas a baixa; demais ficam ignoradas.
 */
export function parsearOfx(conteudo: string): RegistroExtratoParseado[] {
  const blocos = conteudo.split(/<STMTTRN>/i).slice(1);
  if (blocos.length > MAX_TRANSACOES_EXTRATO) {
    throw new DominioErro(
      "VALIDACAO",
      `Arquivo OFX excede o limite máximo de ${MAX_TRANSACOES_EXTRATO} transações`,
    );
  }
  const registros: RegistroExtratoParseado[] = [];

  for (let i = 0; i < blocos.length; i++) {
    const raw = blocos[i] ?? "";
    const fimIdx = raw.search(/<\/STMTTRN>/i);
    const bloco = fimIdx >= 0 ? raw.slice(0, fimIdx) : raw;

    const trntype = (extrairTagOfx(bloco, "TRNTYPE") ?? "OTHER").toUpperCase();
    const dtposted = parsearDataOfx(extrairTagOfx(bloco, "DTPOSTED"));
    const trnamt = extrairTagOfx(bloco, "TRNAMT");
    const fitid = extrairTagOfx(bloco, "FITID");
    const memo = extrairTagOfx(bloco, "MEMO") ?? extrairTagOfx(bloco, "NAME");
    const { sinal, absolutoCentavos } = parsearCentavosOfx(trnamt);
    const ehCredito = trntype === "CREDIT" && sinal > 0 && absolutoCentavos > 0n;

    registros.push({
      linha_numero: i + 1,
      tipo_ocorrencia: trntype,
      candidata_baixa: ehCredito,
      nosso_numero: null,
      seu_numero: memo,
      data_ocorrencia: dtposted,
      data_credito: dtposted,
      valor_centavos: absolutoCentavos,
      documento_ref: fitid,
      descricao: memo,
      bruto: `<STMTTRN>${bloco}`,
    });
  }

  return registros;
}
