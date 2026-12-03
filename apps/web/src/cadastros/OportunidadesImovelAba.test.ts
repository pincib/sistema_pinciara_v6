import { describe, expect, it } from "vitest";
import { horarioTarefa } from "./OportunidadesImovelAba.js";

describe("horarioTarefa", () => {
  it("antes das 9h marca hoje às 9h, com 1h de duração", () => {
    const agora = new Date(2026, 11, 3, 7, 30);
    const { inicio, fim } = horarioTarefa(agora);
    expect(new Date(inicio)).toEqual(new Date(2026, 11, 3, 9, 0));
    expect(Date.parse(fim) - Date.parse(inicio)).toBe(3_600_000);
  });

  it("depois das 9h marca amanhã às 9h", () => {
    const { inicio } = horarioTarefa(new Date(2026, 11, 3, 15, 0));
    expect(new Date(inicio)).toEqual(new Date(2026, 11, 4, 9, 0));
  });
});
