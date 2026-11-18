import { describe, expect, it } from "vitest";
import {
  ordenarCorretoresRodizio,
  selecionarProximoCorretor,
} from "../../src/comercial/rodizio.js";

describe("6.4 — Ordenação determinística da fila de rodízio", () => {
  it("ordena por menor carga em aberto e desempata por menor id", () => {
    const ordenados = ordenarCorretoresRodizio([
      { corretor_id: 30, nome: "C", carga_aberta: 2, usuario_id: null },
      { corretor_id: 20, nome: "B", carga_aberta: 1, usuario_id: null },
      { corretor_id: 10, nome: "A", carga_aberta: 1, usuario_id: null },
    ]);
    expect(ordenados.map((c) => c.corretor_id)).toEqual([10, 20, 30]);
    expect(selecionarProximoCorretor(ordenados, 10)?.corretor_id).toBe(20);
    expect(selecionarProximoCorretor(ordenados)?.corretor_id).toBe(10);
  });
});
