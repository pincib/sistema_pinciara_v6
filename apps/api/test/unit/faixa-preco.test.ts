import { describe, expect, it } from "vitest";
import { faixaPreco } from "../../src/comercial/leads/imoveis-semelhantes.service.js";

describe("faixaPreco", () => {
  it("±15% com limites arredondados para o milhar", () => {
    // R$ 1.000.000 -> 850.000 a 1.150.000
    expect(faixaPreco(100_000_000n)).toEqual({ min_reais: 850_000, max_reais: 1_150_000 });
    // R$ 333.333 -> 283.333,05 e 383.332,95 -> 283.000 a 383.000
    expect(faixaPreco(33_333_300n)).toEqual({ min_reais: 283_000, max_reais: 383_000 });
  });

  it("sem orçamento não gera faixa", () => {
    expect(faixaPreco(null)).toBeNull();
    expect(faixaPreco(0n)).toBeNull();
  });
});
