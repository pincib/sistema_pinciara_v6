import { describe, expect, it } from "vitest";
import { comodidadesPara } from "./imoveis.comodidades.js";

describe("comodidadesPara", () => {
  it("distingue residencial, comercial e galpão com chaves únicas por coluna", () => {
    const res = comodidadesPara("residencial", "apartamento");
    const com = comodidadesPara("comercial", "loja");
    const gal = comodidadesPara("comercial", "galpao");
    expect(res.some((g) => g.titulo === "Lazer")).toBe(true);
    expect(com.some((g) => g.titulo === "Lazer")).toBe(false);
    expect(gal[0]?.itens.some((i) => i.chave === "ponte_rolante")).toBe(true);
    for (const cat of [res, com, gal]) {
      const porColuna = new Map<string, string[]>();
      for (const g of cat)
        porColuna.set(g.coluna, [
          ...(porColuna.get(g.coluna) ?? []),
          ...g.itens.map((i) => i.chave),
        ]);
      for (const chaves of porColuna.values()) expect(new Set(chaves).size).toBe(chaves.length);
    }
  });
});
