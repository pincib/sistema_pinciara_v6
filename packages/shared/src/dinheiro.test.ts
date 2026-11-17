import { describe, expect, it } from "vitest";
import {
  arredondarMeioCentavoParaCima,
  converterReaisParaCentavos,
  dividirPorCotas,
  formatarReais,
  multiplicarPb,
  parcelar,
  somar,
  subtrair,
} from "./dinheiro.js";
import { DominioErro } from "./erros.js";

describe("dinheiro", () => {
  it("soma e subtrai centavos inteiros em bigint", () => {
    expect(somar(100n, 250n, -50n)).toBe(300n);
    expect(subtrair(1000n, 350n)).toBe(650n);
  });

  it("arredonda meio centavo para cima (longe do zero)", () => {
    expect(arredondarMeioCentavoParaCima(5n, 10n)).toBe(1n);
    expect(arredondarMeioCentavoParaCima(4n, 10n)).toBe(0n);
    expect(arredondarMeioCentavoParaCima(15n, 10n)).toBe(2n);
    expect(arredondarMeioCentavoParaCima(-5n, 10n)).toBe(-1n);
    expect(arredondarMeioCentavoParaCima(0n, 10n)).toBe(0n);
    expect(arredondarMeioCentavoParaCima(100000n * 100n * 10n, 300000n)).toBe(333n);
    expect(() => arredondarMeioCentavoParaCima(5n, 0n)).toThrow(DominioErro);
  });

  it("multiplica centavos por pontos-base com arredondamento único", () => {
    expect(multiplicarPb(100000n, 200)).toBe(2000n);
    expect(multiplicarPb(100000n, 1000)).toBe(10000n);
    expect(multiplicarPb(1n, 5000)).toBe(1n);
    expect(multiplicarPb(1n, 4999)).toBe(0n);
  });

  it("divide por cotas pelo método do maior resto com soma exata", () => {
    const partes = dividirPorCotas(1000n, [3333, 3333, 3334]);
    expect(partes).toEqual([333n, 333n, 334n]);
    expect(somar(...partes)).toBe(1000n);

    const pequenas = dividirPorCotas(10n, [3333, 3333, 3334]);
    expect(pequenas).toEqual([3n, 3n, 4n]);
    expect(somar(...pequenas)).toBe(10n);

    const empate = dividirPorCotas(101n, [5000, 5000]);
    expect(empate).toEqual([51n, 50n]);
    expect(somar(...empate)).toBe(101n);
  });

  it("recusa cotas inválidas ou que não somam 10000", () => {
    expect(() => dividirPorCotas(1000n, [3333, 3333, 3333])).toThrow(DominioErro);
    expect(() => dividirPorCotas(1000n, [10000, 0])).toThrow(DominioErro);
    expect(() => dividirPorCotas(1000n, [])).toThrow(DominioErro);
  });

  it("parcela colocando centavos residuais nas primeiras parcelas", () => {
    expect(parcelar(100n, 3)).toEqual([34n, 33n, 33n]);
    expect(parcelar(100000n, 3)).toEqual([33334n, 33333n, 33333n]);
    expect(parcelar(0n, 2)).toEqual([0n, 0n]);
    expect(() => parcelar(100n, 0)).toThrow(DominioErro);
  });

  it("converte string monetária pt-BR para centavos sem ponto flutuante", () => {
    expect(converterReaisParaCentavos("1.500,50")).toBe(150050n);
    expect(converterReaisParaCentavos("R$ 1.500,50")).toBe(150050n);
    expect(converterReaisParaCentavos("1500")).toBe(150000n);
    expect(converterReaisParaCentavos("1500,5")).toBe(150050n);
    expect(converterReaisParaCentavos("1.500")).toBe(150000n);
    expect(converterReaisParaCentavos("-25,09")).toBe(-2509n);
    expect(() => converterReaisParaCentavos("")).toThrow(DominioErro);
    expect(() => converterReaisParaCentavos("1,234")).toThrow(DominioErro);
    expect(() => converterReaisParaCentavos("abc")).toThrow(DominioErro);
  });

  it("formata centavos em reais pt-BR", () => {
    expect(formatarReais(150050n)).toBe("R$ 1.500,50");
    expect(formatarReais(0n)).toBe("R$ 0,00");
    expect(formatarReais(5n)).toBe("R$ 0,05");
    expect(formatarReais(-505n)).toBe("-R$ 5,05");
  });
});
