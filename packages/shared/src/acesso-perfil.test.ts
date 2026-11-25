import { describe, expect, it } from "vitest";
import { perfilTemAcessoTotal } from "./nucleo.schemas.js";

describe("perfilTemAcessoTotal", () => {
  it("gestor sempre; comercial só fora de Fin/Adm; demais nunca", () => {
    expect(perfilTemAcessoTotal("gestor", "financeiro")).toBe(true);
    for (const m of [
      "cadastros",
      "comercial",
      "produtividade",
      "negocios",
      "nucleo",
      "indicadores",
    ]) {
      expect(perfilTemAcessoTotal("comercial", m)).toBe(true);
    }
    for (const m of ["financeiro", "contratos", "operacoes", "conciliacao"]) {
      expect(perfilTemAcessoTotal("comercial", m)).toBe(false);
    }
    expect(perfilTemAcessoTotal("financeiro", "cadastros")).toBe(false);
  });
});
