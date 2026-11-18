import { describe, expect, it } from "vitest";
import { transicaoFunilPermitida, validarTransicaoFunil } from "../../src/comercial/funil.js";

describe("6.2 — Matriz pura de transições do funil de leads", () => {
  it("permite o fluxo completo e proíbe saltos ou retornos indevidos", () => {
    expect(transicaoFunilPermitida("novo", "contato")).toBe(true);
    expect(transicaoFunilPermitida("novo", "ganho")).toBe(false);
    expect(transicaoFunilPermitida("contato", "visita")).toBe(true);
    expect(transicaoFunilPermitida("visita", "proposta")).toBe(true);
    expect(transicaoFunilPermitida("proposta", "negociacao")).toBe(true);
    expect(transicaoFunilPermitida("negociacao", "ganho")).toBe(true);
    expect(transicaoFunilPermitida("ganho", "negociacao")).toBe(true);
    expect(transicaoFunilPermitida("ganho", "perdido")).toBe(false);
    expect(transicaoFunilPermitida("perdido", "novo")).toBe(true);
    expect(transicaoFunilPermitida("perdido", "contato")).toBe(true);
    expect(transicaoFunilPermitida("perdido", "visita")).toBe(true);
    expect(transicaoFunilPermitida("perdido", "proposta")).toBe(false);
    expect(() => validarTransicaoFunil("novo", "ganho")).toThrow(/Transição inválida/i);
  });
});
