import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RespostaSessao } from "../api/cliente.js";
import { RotasApp } from "../app/App.js";

function respostaJson(dados: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ "Content-Type": "application/json" }),
    text: async () => JSON.stringify(dados),
  };
}

function sessaoAjuda(): RespostaSessao {
  return {
    usuario: {
      id: 1,
      nome: "Maria Gestora",
      email: "gestor@pinciara.local",
      perfil: "gestor",
      trocar_senha: false,
    },
    modulos: ["nucleo", "contratos", "financeiro", "ajuda", "avisos"],
    permissoes: {},
    csrf: "csrf-ajuda",
  };
}

const guiaMock = {
  blocos: [
    {
      bloco: "contrato",
      titulo: "1. Contrato de Locação e Garantias",
      resumo: "O contrato vincula imóvel ativo, inquilino(s) com cotas somando 100% e garantia.",
      detalhes: ["Valores em centavos e percentuais em pontos-base."],
      visto: false,
      visto_em: null,
    },
    {
      bloco: "repasse",
      titulo: "5. Repasse aos Proprietários e IRRF",
      resumo: "O repasse rateia a base entre proprietários pelo método do maior resto.",
      detalhes: ["Previsão padrão de 5 dias úteis."],
      visto: true,
      visto_em: "2026-11-18T10:00:00.000Z",
    },
  ],
  glossario: [
    {
      termo: "caucao",
      titulo: "Caução",
      definicao: "Modalidade de garantia locatícia; devolução e correção: regra a definir.",
    },
    {
      termo: "razao",
      titulo: "Razão",
      definicao: "Livro contábil append-only com hash SHA-256.",
    },
  ],
  exemplo_numerico: {
    entradas: {
      aluguel_mensal_centavos: "1000000",
      inicio_contrato: "2026-11-16",
      fim_contrato: "2027-11-15",
      competencia: "2026-11",
      condominio_nao_repassavel_centavos: "60000",
      taxa_adm_pb: 1000,
      vencimento: "2026-11-20",
      data_pagamento: "2026-11-25",
    },
    cobranca: {
      dias_vigencia: 15,
      dias_mes: 30,
      aluguel_pro_rata_centavos: "500000",
      aluguel_pro_rata_formatado: "R$ 5.000,00",
      condominio_centavos: "60000",
      valor_nominal_centavos: "560000",
      valor_nominal_formatado: "R$ 5.600,00",
    },
    baixa: {
      dias_atraso: 5,
      multa_centavos: "11200",
      multa_formatada: "R$ 112,00",
      juros_centavos: "933",
      juros_formatado: "R$ 9,33",
      total_pago_centavos: "572133",
      total_pago_formatado: "R$ 5.721,33",
    },
    repasse: {
      base_total_centavos: "512133",
      base_total_formatada: "R$ 5.121,33",
      taxa_adm_total_centavos: "50000",
      taxa_adm_total_formatada: "R$ 500,00",
      parcelas: [
        {
          pessoa_id: 1,
          nome: "Proprietário PF (60%)",
          tipo_pessoa: "PF",
          cota_pb: 6000,
          base_centavos: "307280",
          base_formatada: "R$ 3.072,80",
          taxa_adm_centavos: "30000",
          taxa_adm_formatada: "R$ 300,00",
          irrf_centavos: "4120",
          irrf_formatado: "R$ 41,20",
          liquido_centavos: "273160",
          liquido_formatado: "R$ 2.731,60",
        },
        {
          pessoa_id: 2,
          nome: "Proprietário PJ (40%)",
          tipo_pessoa: "PJ",
          cota_pb: 4000,
          base_centavos: "204853",
          base_formatada: "R$ 2.048,53",
          taxa_adm_centavos: "20000",
          taxa_adm_formatada: "R$ 200,00",
          irrf_centavos: "0",
          irrf_formatado: "R$ 0,00",
          liquido_centavos: "184853",
          liquido_formatado: "R$ 1.848,53",
        },
      ],
    },
  },
};

function stubAjudaAvisos(opts?: {
  onPut?: (url: string, body: unknown) => Promise<ReturnType<typeof respostaJson>>;
  onPost?: (url: string) => Promise<ReturnType<typeof respostaJson>>;
}) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init?.method ?? "GET").toUpperCase();
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;

    if (url.includes("/avisos/contador")) {
      return respostaJson({ nao_lidos: 3 });
    }
    if (url.endsWith("/avisos/preferencias") && method === "GET") {
      return respostaJson({ usuario_id: 1, sino: true, atualizado_em: null });
    }
    if (url.includes("/avisos?") || url.endsWith("/avisos")) {
      return respostaJson({
        dados: [
          {
            id: 11,
            tipo: "vencimento_contrato",
            mensagem: "Contrato CT00010 vence em 5 dias",
            link: "/contratos/10",
            lido_em: null,
            criado_em: "2026-11-19T09:00:00.000Z",
            origem_chave: "ct:10",
          },
        ],
        nao_lidos: 3,
        pagina: 1,
        limite: 20,
        total: 1,
      });
    }
    if (url.endsWith("/ajuda/guia")) {
      return respostaJson(guiaMock);
    }
    if (method === "PUT" && opts?.onPut) {
      return opts.onPut(url, body);
    }
    if (method === "POST" && opts?.onPost) {
      return opts.onPost(url);
    }
    return respostaJson({ dados: [] });
  });
}

describe("10.14 — Ajuda e avisos na tela (Guia com exemplo do backend, Glossário, Avisos, Sino e ComoFunciona em Contratos)", () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("exibe página Guia com diagrama, responsáveis, exemplo calculado igual ao backend, glossário e marca visto", async () => {
    const putCalls: string[] = [];
    vi.stubGlobal(
      "fetch",
      stubAjudaAvisos({
        onPut: async (u) => {
          putCalls.push(u);
          return respostaJson({
            usuario_id: 1,
            bloco: "contrato",
            visto_em: "2026-11-19T12:00:00Z",
          });
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={["/ajuda"]}>
        <RotasApp sessaoInicial={sessaoAjuda()} />
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole("heading", { name: /Guia: do contrato ao repasse/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/R\$ 5\.721,33/)).toBeInTheDocument();
    expect(screen.getByText(/R\$ 2\.731,60/)).toBeInTheDocument();
    expect(screen.getByText(/Caução/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Marcar como visto/i }));
    await waitFor(() => {
      expect(putCalls).toContain("/api/v1/ajuda/marcas/contrato");
    });
  });

  it("mostra contagem no sino, lista avisos, permite marcar lido e salvar preferência de sino", async () => {
    const postCalls: string[] = [];
    const putBodies: unknown[] = [];
    vi.stubGlobal(
      "fetch",
      stubAjudaAvisos({
        onPost: async (u) => {
          postCalls.push(u);
          return respostaJson({ id: 11, lido_em: "2026-11-19T12:00:00Z" });
        },
        onPut: async (_u, body) => {
          putBodies.push(body);
          return respostaJson({
            usuario_id: 1,
            sino: false,
            atualizado_em: "2026-11-19T12:00:00Z",
          });
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={["/avisos"]}>
        <RotasApp sessaoInicial={sessaoAjuda()} />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: "Avisos" })).toBeInTheDocument();
    expect(await screen.findByText("Contrato CT00010 vence em 5 dias")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /3 não lidos/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Marcar aviso como lido/i }));
    await waitFor(() => {
      expect(postCalls).toContain("/api/v1/avisos/11/lido");
    });

    fireEvent.click(screen.getByLabelText(/Exibir avisos no sino/i));
    await waitFor(() => {
      expect(putBodies).toContainEqual({ sino: false });
    });
  });

  it("exibe ajuda recolhível em Contratos aberta na primeira visita e lembrada em localStorage", async () => {
    vi.stubGlobal("fetch", stubAjudaAvisos());

    const { unmount } = render(
      <MemoryRouter initialEntries={["/contratos"]}>
        <RotasApp sessaoInicial={sessaoAjuda()} />
      </MemoryRouter>,
    );

    const resumo = await screen.findByText(/Como funciona: Fluxo de contratos e reajustes/i);
    const details = resumo.closest("details");
    expect(details).toHaveAttribute("open");

    fireEvent.click(resumo);
    await waitFor(() => {
      expect(localStorage.getItem("pinciara:ajuda-vista:contratos")).toBe("fechada");
    });

    unmount();

    render(
      <MemoryRouter initialEntries={["/contratos"]}>
        <RotasApp sessaoInicial={sessaoAjuda()} />
      </MemoryRouter>,
    );
    const resumoDepois = await screen.findByText(/Como funciona: Fluxo de contratos e reajustes/i);
    expect(resumoDepois.closest("details")).not.toHaveAttribute("open");
  });
});
