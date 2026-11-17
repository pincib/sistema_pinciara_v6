import { describe, expect, it } from "vitest";
import { calcularEncargos } from "../../src/financeiro/encargos.js";

describe("4.3 — Cálculo puro de encargos (multa 2% + juros 1% a.m. pro rata die)", () => {
  it("calcula multa de 2% e juros de 1%/30d para R$ 1.000,00 com 10 dias de atraso", () => {
    const res = calcularEncargos({
      valorNominalCentavos: 100_000n,
      vencimentoEfetivoIso: "2026-04-10",
      dataPagamentoIso: "2026-04-20",
    });
    expect(res.diasAtraso).toBe(10);
    expect(res.multaCentavos).toBe(2_000n);
    expect(res.jurosCentavos).toBe(333n);
    expect(res.totalDevidoCentavos).toBe(102_333n);
  });

  it("zera multa e juros no dia do vencimento e antes do vencimento", () => {
    const noDia = calcularEncargos({
      valorNominalCentavos: 100_000n,
      vencimentoEfetivoIso: "2026-04-10",
      dataPagamentoIso: "2026-04-10",
    });
    expect(noDia).toEqual({
      diasAtraso: 0,
      multaCentavos: 0n,
      jurosCentavos: 0n,
      totalDevidoCentavos: 100_000n,
    });

    const antes = calcularEncargos({
      valorNominalCentavos: 100_000n,
      vencimentoEfetivoIso: "2026-04-10",
      dataPagamentoIso: "2026-04-05",
    });
    expect(antes).toEqual({
      diasAtraso: 0,
      multaCentavos: 0n,
      jurosCentavos: 0n,
      totalDevidoCentavos: 100_000n,
    });
  });

  it("arredonda meio centavo para cima em multa e juros", () => {
    // 46500 * 100 * 1 / 300000 = 15,5 -> 16 centavos
    const res = calcularEncargos({
      valorNominalCentavos: 46_500n,
      vencimentoEfetivoIso: "2026-04-10",
      dataPagamentoIso: "2026-04-11",
    });
    expect(res.diasAtraso).toBe(1);
    expect(res.multaCentavos).toBe(930n);
    expect(res.jurosCentavos).toBe(16n);
    expect(res.totalDevidoCentavos).toBe(47_446n);
  });
});
