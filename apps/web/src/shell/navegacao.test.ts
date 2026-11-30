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
  it("comercial vê os mesmos módulos operacionais que o gestor fora de Fin/Adm, mas nunca vê Administração", () => {
    const itensGestor = ids(sessao("gestor", MODULOS_SEM_FIN_ADM));
    const itensComercial = ids(sessao("comercial", MODULOS_SEM_FIN_ADM));
    expect(itensGestor).toContain("admin");
    expect(itensComercial).not.toContain("admin");
    expect(itensComercial).toEqual(itensGestor.filter((id) => id !== "admin"));
    expect(itensComercial).toEqual(
      expect.arrayContaining(["cadastros", "comercial", "produtividade", "negocios", "dashboards"]),
    );
  });

  it("comercial nunca vê Fin/Adm nem Administração, mesmo religados", () => {
    const todos = [...MODULOS_SEM_FIN_ADM, "financeiro", "contratos", "operacoes"];
    const itens = ids(sessao("comercial", todos));
    for (const id of ["financeiro", "contratos", "operacoes", "admin"]) {
      expect(itens).not.toContain(id);
      expect(ids(sessao("gestor", todos))).toContain(id);
    }
  });
});
