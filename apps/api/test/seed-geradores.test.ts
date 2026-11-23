import { normalizarTelefoneBr, validarCnpj, validarCpf } from "@pinciara/shared";
import { describe, expect, it } from "vitest";
import {
  calcularMultaJurosSintetico,
  competenciasAnteriores,
  gerarCnpjSintetico,
  gerarCpfSintetico,
  gerarTelefoneSintetico,
  verificarAmbienteNaoProducao,
} from "../db/seed-geradores.ts";

describe("seed-geradores", () => {
  it("aborta quando NODE_ENV === 'production'", () => {
    expect(() => verificarAmbienteNaoProducao("production")).toThrow(/NODE_ENV=production/);
    expect(() => verificarAmbienteNaoProducao("PRODUCTION")).toThrow(/NODE_ENV=production/);
    expect(() => verificarAmbienteNaoProducao("development")).not.toThrow();
    expect(() => verificarAmbienteNaoProducao(undefined)).not.toThrow();
  });

  it("gera CPFs e CNPJs sintéticos válidos e distintos", () => {
    const cpfs = new Set<string>();
    const cnpjs = new Set<string>();
    for (let i = 1; i <= 50; i += 1) {
      const cpf = gerarCpfSintetico(i);
      const cnpj = gerarCnpjSintetico(i);
      expect(validarCpf(cpf)).toBe(cpf);
      expect(validarCnpj(cnpj)).toBe(cnpj);
      cpfs.add(cpf);
      cnpjs.add(cnpj);
    }
    expect(cpfs.size).toBe(50);
    expect(cnpjs.size).toBe(50);
  });

  it("gera telefones brasileiros válidos no padrão DDI 55", () => {
    for (let i = 1; i <= 20; i += 1) {
      const tel = gerarTelefoneSintetico(i);
      expect(normalizarTelefoneBr(tel)).toBe(tel);
    }
  });

  it("gera competências ordenadas e encargos inteiros sem float", () => {
    const comps = competenciasAnteriores(7, new Date("2026-11-22T12:00:00Z"));
    expect(comps).toEqual([
      "2026-05",
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
    ]);

    const encargos = calcularMultaJurosSintetico(300_000n, 3);
    expect(encargos.multaCentavos).toBe(6_000n);
    expect(encargos.jurosCentavos).toBe(300n);
  });
});
