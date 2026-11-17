import { describe, expect, it } from "vitest";
import {
  type DefinicaoCampoPersonalizado,
  validarValoresCamposPersonalizados,
} from "./campos-personalizados.js";
import { DominioErro } from "./erros.js";

const definicoesBase: DefinicaoCampoPersonalizado[] = [
  {
    id: 1,
    tipo_registro: "imovel",
    chave: "valor_condominio_extra",
    rotulo: "Condomínio extra",
    tipo_campo: "dinheiro",
    opcoes: null,
    obrigatorio: true,
    ativo: true,
  },
  {
    id: 2,
    tipo_registro: "imovel",
    chave: "posicao_sol",
    rotulo: "Posição do sol",
    tipo_campo: "selecao",
    opcoes: ["manha", "tarde"],
    obrigatorio: false,
    ativo: true,
  },
  {
    id: 3,
    tipo_registro: "imovel",
    chave: "percentual_desconto",
    rotulo: "Desconto",
    tipo_campo: "percentual",
    opcoes: null,
    obrigatorio: false,
    ativo: true,
  },
  {
    id: 4,
    tipo_registro: "imovel",
    chave: "entrega_prevista",
    rotulo: "Entrega prevista",
    tipo_campo: "data",
    opcoes: null,
    obrigatorio: false,
    ativo: true,
  },
];

describe("campos personalizados — validação por schema do tipo", () => {
  it("aceita string de centavos no tipo dinheiro e recusa número ou decimal", () => {
    const ok = validarValoresCamposPersonalizados(definicoesBase, {
      valor_condominio_extra: "150000",
      posicao_sol: "manha",
      percentual_desconto: 500,
      entrega_prevista: "2026-12-01",
    });

    expect(ok.valor_condominio_extra).toBe("150000");

    for (const invalido of [150000, "1500.00", "1.500,00", "abc", ""]) {
      expect(() =>
        validarValoresCamposPersonalizados(definicoesBase, {
          valor_condominio_extra: invalido,
        }),
      ).toThrow(DominioErro);
    }
  });

  it("recusa valor fora da lista no tipo selecao e data inexistente", () => {
    expect(() =>
      validarValoresCamposPersonalizados(definicoesBase, {
        valor_condominio_extra: "10000",
        posicao_sol: "norte",
      }),
    ).toThrow(DominioErro);

    expect(() =>
      validarValoresCamposPersonalizados(definicoesBase, {
        valor_condominio_extra: "10000",
        entrega_prevista: "2026-02-30",
      }),
    ).toThrow(DominioErro);
  });

  it("preserva valores já gravados quando o campo é desativado e não exige obrigatoriedade", () => {
    const iniciais = validarValoresCamposPersonalizados(definicoesBase, {
      valor_condominio_extra: "25000",
      posicao_sol: "tarde",
    });

    const aposDesativacao = definicoesBase.map((c) =>
      c.chave === "valor_condominio_extra" ? { ...c, ativo: false } : c,
    );

    const resultado = validarValoresCamposPersonalizados(
      aposDesativacao,
      { posicao_sol: "manha" },
      iniciais,
    );

    expect(resultado).toEqual({
      valor_condominio_extra: "25000",
      posicao_sol: "manha",
    });
  });
});
