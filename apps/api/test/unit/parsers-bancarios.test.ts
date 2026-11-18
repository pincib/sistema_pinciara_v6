import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parsearCnab240 } from "../../src/conciliacao/parsers/cnab240.js";
import { parsearCnab400 } from "../../src/conciliacao/parsers/cnab400.js";
import { parsearOfx } from "../../src/conciliacao/parsers/ofx.js";

function montarLinha240T(opts: {
  movimento: string;
  nossoNumero: string;
  valorCentavos: string;
  seuNumero: string;
}): string {
  const buf = Array.from({ length: 240 }, () => " ");
  const write = (start: number, val: string) => {
    for (let i = 0; i < val.length; i++) buf[start + i] = val[i] ?? " ";
  };
  write(0, "0010001");
  write(7, "3");
  write(8, "00001");
  write(13, "T");
  write(15, opts.movimento.padStart(2, "0"));
  write(37, opts.nossoNumero.padEnd(20, " "));
  write(81, opts.valorCentavos.padStart(15, "0"));
  write(105, opts.seuNumero.padEnd(25, " "));
  return buf.join("");
}

function montarLinha240U(opts: {
  movimento: string;
  valorPagoCentavos: string;
  dataOcorrenciaDdMmYyyy: string;
  dataCreditoDdMmYyyy: string;
}): string {
  const buf = Array.from({ length: 240 }, () => " ");
  const write = (start: number, val: string) => {
    for (let i = 0; i < val.length; i++) buf[start + i] = val[i] ?? " ";
  };
  write(0, "0010001");
  write(7, "3");
  write(8, "00002");
  write(13, "U");
  write(15, opts.movimento.padStart(2, "0"));
  write(77, opts.valorPagoCentavos.padStart(15, "0"));
  write(137, opts.dataOcorrenciaDdMmYyyy);
  write(145, opts.dataCreditoDdMmYyyy);
  return buf.join("");
}

function montarLinha400Detalhe(opts: {
  ocorrencia: string;
  nossoNumero: string;
  dataOcorrenciaDdMmYy: string;
  seuNumero: string;
  valorCentavos: string;
  dataCreditoDdMmYy: string;
}): string {
  const buf = Array.from({ length: 400 }, () => " ");
  const write = (start: number, val: string) => {
    for (let i = 0; i < val.length; i++) buf[start + i] = val[i] ?? " ";
  };
  write(0, "1");
  write(70, opts.nossoNumero.padEnd(12, " "));
  write(108, opts.ocorrencia.padStart(2, "0"));
  write(110, opts.dataOcorrenciaDdMmYy);
  write(116, opts.seuNumero.padEnd(10, " "));
  write(253, opts.valorCentavos.padStart(13, "0"));
  write(295, opts.dataCreditoDdMmYy);
  return buf.join("");
}

describe("5.1 — Parsers bancários CNAB 240, CNAB 400 e OFX", () => {
  it("parseia CNAB 240 aceitando somente ocorrências 06, 15 e 17 como candidatas a baixa", () => {
    const headerArq = `00100000${" ".repeat(232)}`;
    const t06 = montarLinha240T({
      movimento: "06",
      nossoNumero: "NN-001",
      valorCentavos: "150000",
      seuNumero: "COB-1",
    });
    const u06 = montarLinha240U({
      movimento: "06",
      valorPagoCentavos: "152333",
      dataOcorrenciaDdMmYyyy: "10042026",
      dataCreditoDdMmYyyy: "11042026",
    });
    const t02 = montarLinha240T({
      movimento: "02",
      nossoNumero: "NN-002",
      valorCentavos: "100000",
      seuNumero: "COB-2",
    });
    const u02 = montarLinha240U({
      movimento: "02",
      valorPagoCentavos: "0",
      dataOcorrenciaDdMmYyyy: "10042026",
      dataCreditoDdMmYyyy: "10042026",
    });
    const trailerArq = `00199999${" ".repeat(232)}`;

    const itens = parsearCnab240([headerArq, t06, u06, t02, u02, trailerArq].join("\n"));
    expect(itens).toHaveLength(2);
    expect(itens[0]).toMatchObject({
      tipo_ocorrencia: "06",
      candidata_baixa: true,
      nosso_numero: "NN-001",
      seu_numero: "COB-1",
      valor_centavos: 152333n,
      data_ocorrencia: "2026-04-10",
      data_credito: "2026-04-11",
    });
    expect(itens[1]).toMatchObject({
      tipo_ocorrencia: "02",
      candidata_baixa: false,
    });
  });

  it("parseia CNAB 400 aceitando somente ocorrências 06, 15 e 17 como candidatas a baixa", () => {
    const header = `02RETORNO01COBRANCA${" ".repeat(381)}`;
    const l15 = montarLinha400Detalhe({
      ocorrencia: "15",
      nossoNumero: "4001",
      dataOcorrenciaDdMmYy: "150426",
      seuNumero: "COB-15",
      valorCentavos: "250099",
      dataCreditoDdMmYy: "160426",
    });
    const l17 = montarLinha400Detalhe({
      ocorrencia: "17",
      nossoNumero: "4002",
      dataOcorrenciaDdMmYy: "160426",
      seuNumero: "COB-17",
      valorCentavos: "100000",
      dataCreditoDdMmYy: "170426",
    });
    const l03 = montarLinha400Detalhe({
      ocorrencia: "03",
      nossoNumero: "4003",
      dataOcorrenciaDdMmYy: "160426",
      seuNumero: "COB-03",
      valorCentavos: "100000",
      dataCreditoDdMmYy: "000000",
    });
    const trailer = `9${" ".repeat(399)}`;

    const itens = parsearCnab400([header, l15, l17, l03, trailer].join("\n"));
    expect(itens).toHaveLength(3);
    expect(itens[0]?.candidata_baixa).toBe(true);
    expect(itens[0]?.valor_centavos).toBe(250099n);
    expect(itens[0]?.data_ocorrencia).toBe("2026-04-15");
    expect(itens[1]?.candidata_baixa).toBe(true);
    expect(itens[2]?.candidata_baixa).toBe(false);
  });

  it("parseia OFX sintético aceitando somente CREDIT positivo como candidato a baixa", () => {
    const caminho = resolve(process.cwd(), "test/fixtures/ofx-sintetico.ofx");
    const itens = parsearOfx(readFileSync(caminho, "utf8"));
    expect(itens).toHaveLength(3);
    expect(itens[0]).toMatchObject({
      tipo_ocorrencia: "CREDIT",
      candidata_baixa: true,
      valor_centavos: 150000n,
      data_ocorrencia: "2026-04-10",
      documento_ref: "FIT-202604-001",
    });
    expect(itens[1]).toMatchObject({
      tipo_ocorrencia: "DEBIT",
      candidata_baixa: false,
      valor_centavos: 4590n,
    });
    expect(itens[2]).toMatchObject({
      tipo_ocorrencia: "CREDIT",
      candidata_baixa: true,
      valor_centavos: 220055n,
    });
  });
});
