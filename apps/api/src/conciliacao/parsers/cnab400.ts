import { DominioErro } from "@pinciara/shared";
import { MAX_TRANSACOES_EXTRATO } from "./ofx.js";
import {
  OCORRENCIAS_LIQUIDACAO_CNAB,
  parsearCentavosInteiros,
  parsearDataDdMmYy,
  type RegistroExtratoParseado,
} from "./tipos.js";

/**
 * Parser FEBRABAN CNAB 400 retorno (registros detalhe com prefixo '1').
 * Apenas ocorrências 06, 15 e 17 ficam candidatas a baixa.
 */
export function parsearCnab400(conteudo: string): RegistroExtratoParseado[] {
  const linhas = conteudo
    .split(/\r?\n/)
    .map((l) => l.replace(/\r$/, ""))
    .filter((l) => l.length > 0);
  if (linhas.length > MAX_TRANSACOES_EXTRATO + 20) {
    throw new DominioErro(
      "VALIDACAO",
      `Arquivo CNAB 400 excede o limite máximo de ${MAX_TRANSACOES_EXTRATO} transações`,
    );
  }

  const registros: RegistroExtratoParseado[] = [];

  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i] ?? "";
    if (linha.length < 301 || linha.slice(0, 1) !== "1") {
      continue;
    }

    const nossoNumero = linha.slice(70, 82).trim() || linha.slice(62, 70).trim();
    const ocorrencia = linha.slice(108, 110).trim();
    const dataOcorrencia = parsearDataDdMmYy(linha.slice(110, 116));
    const seuNumero = linha.slice(116, 126).trim();
    const valorCentavos = parsearCentavosInteiros(linha.slice(253, 266));
    const dataCredito = parsearDataDdMmYy(linha.slice(295, 301)) ?? dataOcorrencia;
    const ehLiquidacao = OCORRENCIAS_LIQUIDACAO_CNAB.has(ocorrencia);

    registros.push({
      linha_numero: i + 1,
      tipo_ocorrencia: ocorrencia,
      candidata_baixa: ehLiquidacao && valorCentavos > 0n,
      nosso_numero: nossoNumero || null,
      seu_numero: seuNumero || null,
      data_ocorrencia: dataOcorrencia,
      data_credito: dataCredito,
      valor_centavos: valorCentavos,
      documento_ref: seuNumero || nossoNumero || null,
      descricao: `CNAB400 ocorrência ${ocorrencia}`,
      bruto: linha,
    });
  }

  return registros;
}
