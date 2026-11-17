import { describe, expect, it } from "vitest";
import {
  calcularAniversarioReajuste,
  calcularDataVencimentoBase,
  calcularVencimentoEfetivo,
  diferencaDias,
  ehCompetenciaValida,
  ehDiaUtil,
  proximoDiaUtil,
  somarDiasUteis,
  somarMesesCompetencia,
  ultimoDiaDoMes,
} from "./datas.js";
import { DominioErro } from "./erros.js";

describe("datas", () => {
  it("valida e soma competências AAAA-MM", () => {
    expect(ehCompetenciaValida("2026-11")).toBe(true);
    expect(ehCompetenciaValida("2026-00")).toBe(false);
    expect(ehCompetenciaValida("2026-13")).toBe(false);
    expect(ehCompetenciaValida("26-11")).toBe(false);

    expect(somarMesesCompetencia("2026-11", 2)).toBe("2027-01");
    expect(somarMesesCompetencia("2026-01", -1)).toBe("2025-12");
    expect(() => somarMesesCompetencia("invalida", 1)).toThrow(DominioErro);
  });

  it("calcula último dia do mês e vencimento para dias 29-31 sem antecipar", () => {
    expect(ultimoDiaDoMes(2024, 2)).toBe(29);
    expect(ultimoDiaDoMes(2026, 2)).toBe(28);
    expect(ultimoDiaDoMes(2026, 1)).toBe(31);

    expect(calcularDataVencimentoBase("2026-01", 31)).toBe("2026-01-31");
    expect(calcularDataVencimentoBase("2026-02", 30)).toBe("2026-02-28");
    expect(calcularDataVencimentoBase("2024-02", 30)).toBe("2024-02-29");
    expect(calcularDataVencimentoBase("2026-04", 31)).toBe("2026-04-30");
  });

  it("prorroga vencimento em fim de semana ou feriado para o próximo dia útil", () => {
    const feriados = new Set(["2026-11-20", "2026-05-01"]);
    expect(ehDiaUtil("2026-11-21", feriados)).toBe(false); // sábado
    expect(ehDiaUtil("2026-11-22", feriados)).toBe(false); // domingo
    expect(ehDiaUtil("2026-11-20", feriados)).toBe(false); // feriado
    expect(ehDiaUtil("2026-11-19", feriados)).toBe(true);

    expect(proximoDiaUtil("2026-11-20", feriados)).toBe("2026-11-23");
    // 2026-03-31 é terça-feira
    expect(calcularVencimentoEfetivo("2026-03", 31, feriados)).toBe("2026-03-31");
    // 2026-05-01 é sexta-feira feriado -> vai para segunda 2026-05-04
    expect(calcularVencimentoEfetivo("2026-05", 1, feriados)).toBe("2026-05-04");
  });

  it("soma dias úteis considerando feriados e calcula diferença de dias e aniversário 29/02", () => {
    const feriados = new Set(["2026-11-20"]);
    expect(somarDiasUteis("2026-11-17", 5, [])).toBe("2026-11-24");
    expect(somarDiasUteis("2026-11-17", 5, feriados)).toBe("2026-11-25");

    expect(diferencaDias("2026-11-10", "2026-11-20")).toBe(10);
    expect(calcularAniversarioReajuste("2024-02-29", 2026)).toBe("2026-02-28");
    expect(calcularAniversarioReajuste("2024-02-29", 2028)).toBe("2028-02-29");
  });
});
