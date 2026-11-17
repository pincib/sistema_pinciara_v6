import { describe, expect, it } from "vitest";
import { DominioErro } from "./erros.js";
import {
  CEM_POR_CENTO_PB,
  converterPercentualParaPb,
  cotasSomamCemPorCento,
  ehPontoBaseValido,
  formatarPontosBase,
  UM_POR_CENTO_PB,
} from "./percentual.js";

describe("percentual", () => {
  it("define constantes de pontos-base", () => {
    expect(CEM_POR_CENTO_PB).toBe(10000);
    expect(UM_POR_CENTO_PB).toBe(100);
  });

  it("valida faixa e soma de pontos-base", () => {
    expect(ehPontoBaseValido(0)).toBe(true);
    expect(ehPontoBaseValido(10000)).toBe(true);
    expect(ehPontoBaseValido(-1)).toBe(false);
    expect(ehPontoBaseValido(10001)).toBe(false);
    expect(ehPontoBaseValido(10.5)).toBe(false);

    expect(cotasSomamCemPorCento([3333, 3333, 3334])).toBe(true);
    expect(cotasSomamCemPorCento([3333, 3333, 3333])).toBe(false);
  });

  it("converte texto de percentual e formata pontos-base", () => {
    expect(converterPercentualParaPb("8,5%")).toBe(850);
    expect(converterPercentualParaPb("10")).toBe(1000);
    expect(converterPercentualParaPb("0,01")).toBe(1);
    expect(() => converterPercentualParaPb("12,345")).toThrow(DominioErro);
    expect(formatarPontosBase(850)).toBe("8,50%");
  });
});
