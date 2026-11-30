import { describe, expect, it } from "vitest";
import { perfilTemAcessoTotal } from "./nucleo.schemas.js";

describe("perfilTemAcessoTotal", () => {
  it("gestor sempre; comercial só fora de Fin/Adm e módulos exclusivos do gestor; demais nunca", () => {
    expect(perfilTemAcessoTotal("gestor", "financeiro")).toBe(true);
    expect(perfilTemAcessoTotal("gestor", "nucleo")).toBe(true);
    for (const m of [
      "cadastros",
      "comercial",
      "produtividade",
      "negocios",
      "placas",
      "indicadores",
      "indicador_comercial",
    ]) {
      expect(perfilTemAcessoTotal("comercial", m)).toBe(true);
    }
    for (const m of [
      "financeiro",
      "contratos",
      "operacoes",
      "conciliacao",
      "indicador_financeiro",
      "nucleo",
      "integracoes",
      "indicador_administrativo",
    ]) {
      expect(perfilTemAcessoTotal("comercial", m)).toBe(false);
    }
    expect(perfilTemAcessoTotal("financeiro", "cadastros")).toBe(false);
  });
});
