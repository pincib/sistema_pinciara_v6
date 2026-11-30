import { DominioErro } from "@pinciara/shared";
import { MAX_TRANSACOES_EXTRATO } from "./ofx.js";
import {
  OCORRENCIAS_LIQUIDACAO_CNAB,
  parsearCentavosInteiros,
  parsearDataDdMmYyyy,
  type RegistroExtratoParseado,
} from "./tipos.js";

/**
 * Parser FEBRABAN CNAB 240 retorno (pares de linhas Segmento T + Segmento U).
 * Apenas ocorrências 06 (liquidação normal), 15 (cartório) e 17 (após baixa) ficam candidatas a baixa.
 */
export function parsearCnab240(conteudo: string): RegistroExtratoParseado[] {
  const linhas = conteudo
    .split(/\r?\n/)
    .map((l) => l.replace(/\r$/, ""))
    .filter((l) => l.length > 0);
  if (linhas.length > MAX_TRANSACOES_EXTRATO * 2 + 20) {
    throw new DominioErro(
      "VALIDACAO",
      `Arquivo CNAB 240 excede o limite máximo de ${MAX_TRANSACOES_EXTRATO} transações`,
    );
  }

  const registros: RegistroExtratoParseado[] = [];
  let pendenteT: {
    linhaNumero: number;
    movimento: string;
    nossoNumero: string;
    seuNumero: string;
    valorTituloCentavos: bigint;
    bruto: string;
  } | null = null;

  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i] ?? "";
    if (linha.length < 160) {
      continue;
    }

    const tipoRegistro = linha.slice(7, 8);
    if (tipoRegistro !== "3") {
      continue;
    }

    const segmento = linha.slice(13, 14).toUpperCase();
    const movimento = linha.slice(15, 17);

    if (segmento === "T") {
      pendenteT = {
        linhaNumero: i + 1,
        movimento,
        nossoNumero: linha.slice(37, 57).trim(),
        seuNumero: linha.slice(105, 130).trim(),
        valorTituloCentavos: parsearCentavosInteiros(linha.slice(81, 96)),
        bruto: linha,
      };
      continue;
    }

    if (segmento === "U" && pendenteT) {
      const valorPago = parsearCentavosInteiros(linha.slice(77, 92));
      const dataOcorrencia = parsearDataDdMmYyyy(linha.slice(137, 145));
      const dataCredito = parsearDataDdMmYyyy(linha.slice(145, 153)) ?? dataOcorrencia;
      const ehLiquidacao = OCORRENCIAS_LIQUIDACAO_CNAB.has(pendenteT.movimento);

      registros.push({
        linha_numero: pendenteT.linhaNumero,
        tipo_ocorrencia: pendenteT.movimento,
        candidata_baixa: ehLiquidacao && valorPago > 0n,
        nosso_numero: pendenteT.nossoNumero || null,
        seu_numero: pendenteT.seuNumero || null,
        data_ocorrencia: dataOcorrencia,
        data_credito: dataCredito,
        valor_centavos: valorPago > 0n ? valorPago : pendenteT.valorTituloCentavos,
        documento_ref: pendenteT.seuNumero || pendenteT.nossoNumero || null,
        descricao: `CNAB240 movimento ${pendenteT.movimento}`,
        bruto: `${pendenteT.bruto}\n${linha}`,
      });
      pendenteT = null;
    }
  }

  return registros;
}
