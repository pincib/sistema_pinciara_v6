import { describe, expect, it } from "vitest";
import type { RespostaSessao } from "../api/cliente.js";
import { filtrarItensMenu } from "./navegacao.js";

const MODULOS_SEM_FIN_ADM = [
  "nucleo",
  "cadastros",
  "placas",
  "comercial",
  "produtividade",
  "negocios",
  "indicadores",
  "avisos",
];

function sessao(perfil: string, modulos: string[]): RespostaSessao {
  return {
    usuario: { id: 1, nome: "Teste", email: "t@pinciara.local", perfil },
    modulos,
    permissoes: {},
    csrf: "csrf",
  };
}

const ids = (s: RespostaSessao) => filtrarItensMenu(s).map((i) => i.id);

describe("menu por perfil", () => {
  it("gestor e comercial veem a mesma lista com Fin/Adm desligados", () => {
    expect(ids(sessao("comercial", MODULOS_SEM_FIN_ADM))).toEqual(
      ids(sessao("gestor", MODULOS_SEM_FIN_ADM)),
    );
    expect(ids(sessao("comercial", MODULOS_SEM_FIN_ADM))).toEqual(
      expect.arrayContaining([
        "cadastros",
        "comercial",
        "produtividade",
        "negocios",
        "dashboards",
        "admin",
      ]),
    );
  });

  it("comercial nunca vê Fin/Adm, mesmo religados", () => {
    const todos = [...MODULOS_SEM_FIN_ADM, "financeiro", "contratos", "operacoes"];
    const itens = ids(sessao("comercial", todos));
    for (const id of ["financeiro", "contratos", "operacoes"]) {
      expect(itens).not.toContain(id);
      expect(ids(sessao("gestor", todos))).toContain(id);
    }
  });
});
