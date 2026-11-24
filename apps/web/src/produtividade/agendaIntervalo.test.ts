import { describe, expect, it } from "vitest";
import { calcularIntervaloAgenda } from "./agendaIntervalo.js";

describe("calcularIntervaloAgenda", () => {
  it("calcula intervalo de dia único", () => {
    const res = calcularIntervaloAgenda("dia", "2026-11-24");
    expect(res.inicioData).toBe("2026-11-24");
    expect(res.fimData).toBe("2026-11-24");
    expect(res.inicioIso).toBe("2026-11-24T00:00:00-03:00");
    expect(res.fimIso).toBe("2026-11-24T23:59:59-03:00");
  });

  it("calcula intervalo semanal cruzando virada de mês", () => {
    const res = calcularIntervaloAgenda("semana", "2026-12-02");
    expect(res.inicioData).toBe("2026-11-29");
    expect(res.fimData).toBe("2026-12-05");
  });

  it("calcula intervalo mensal em fevereiro bissexto e não bissexto", () => {
    expect(calcularIntervaloAgenda("mes", "2026-02-15")).toMatchObject({
      inicioData: "2026-02-01",
      fimData: "2026-02-28",
    });
    expect(calcularIntervaloAgenda("mes", "2024-02-15")).toMatchObject({
      inicioData: "2024-02-01",
      fimData: "2024-02-29",
    });
  });
});
