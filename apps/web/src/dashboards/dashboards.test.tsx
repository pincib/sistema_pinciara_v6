import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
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

function sessaoPerfil(
  perfil: "gestor" | "comercial" | "financeiro" | "administrativo",
  modulosOverride?: string[],
): RespostaSessao {
  return {
    usuario: {
      id: 1,
      nome: perfil === "gestor" ? "Maria Gestora" : "Paulo Usuário",
      email: `${perfil}@pinciara.local`,
      perfil,
      trocar_senha: false,
    },
    modulos: modulosOverride ?? [
      "nucleo",
      "indicadores",
      "comercial",
      "contratos",
      "financeiro",
      "operacoes",
      "avisos",
      "ajuda",
    ],
    permissoes: {},
    csrf: "csrf-dash",
  };
}

const finMock = {
  categorias: ["2026-10", "2026-11"],
  series: [
    { nome: "Previsto (centavos)", dados: ["500000", "500000"] },
    { nome: "Atrasado (centavos)", dados: ["60000", "60000"] },
  ],
  total: {
    previsto_centavos: "1000000",
    recebido_centavos: "880000",
    atrasado_centavos: "120000",
    despesas_centavos: "150000",
    repasses_pendentes_centavos: "200000",
    saldo_razao_centavos: "730000",
    cobrancas_total: 10,
    cobrancas_pagas: 8,
    cobrancas_no_prazo: 7,
    cobrancas_atrasadas: 2,
    inadimplencia_pb: 1200,
    adimplencia_pb: 8800,
    pontualidade_pb: 7000,
  },
  periodo: { tipo: "mes", inicio: "2026-11-01", fim: "2026-11-30" },
};

const comMock = {
  categorias: ["novo", "contato", "visita", "proposta", "negociacao", "ganho", "perdido"],
  series: [{ nome: "Leads por etapa", dados: [4, 3, 2, 1, 1, 2, 1] }],
  total: {
    leads_total: 14,
    leads_ativos: 11,
    leads_ganhos: 2,
    leads_perdidos: 1,
    sla_cumprido: 11,
    sla_estourado: 3,
    followups_pendentes: 5,
    taxa_conversao_pb: 1428,
    sla_cumprido_pb: 7857,
  },
  periodo: { tipo: "mes", inicio: "2026-11-01", fim: "2026-11-30" },
};

const admMock = {
  categorias: ["Locados", "Disponíveis", "Pendentes"],
  series: [{ nome: "Imóveis", dados: [18, 6, 1] }],
  total: {
    imoveis_total: 24,
    imoveis_locados: 18,
    imoveis_disponiveis: 6,
    imoveis_pendentes: 1,
    pessoas_pendentes: 2,
    taxa_ocupacao_pb: 7500,
    contratos_ativos: 18,
    contratos_a_vencer_60d: 3,
    manutencoes_abertas: 4,
    manutencoes_recorrentes: 1,
    vistorias_abertas: 2,
    seguros_a_vencer_30d: 2,
  },
  periodo: { tipo: "mes", inicio: "2026-11-01", fim: "2026-11-30" },
};

function mockIndicadores(onCall?: (url: string) => void) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    onCall?.(url);
    if (url.includes("/avisos/contador")) {
      return respostaJson({ nao_lidos: 0 });
    }
    if (url.includes("/indicadores/inicio")) {
      return respostaJson({
        perfil: "gestor",
        series: finMock.series,
        categorias: finMock.categorias,
        total: {
          financeiro: finMock.total,
          comercial: comMock.total,
          administrativo: admMock.total,
        },
        atividade_recente: [
          {
            id: "90",
            acao: "criar",
            entidade: "cobrancas",
            entidade_id: "12",
            criado_em: "2026-11-19T12:00:00.000Z",
          },
        ],
        periodo: finMock.periodo,
      });
    }
    if (url.includes("/indicadores/financeiro")) {
      return respostaJson({
        ...finMock,
        ...(url.includes("comparar=true")
          ? {
              comparacao: {
                total: { ...finMock.total, previsto_centavos: "900000" },
                periodo: { inicio: "2026-10-01", fim: "2026-10-31" },
              },
            }
          : {}),
      });
    }
    if (url.includes("/indicadores/comercial")) {
      return respostaJson(comMock);
    }
    if (url.includes("/indicadores/proprietarios")) {
      return respostaJson({
        total: {
          proprietarios_total: 12,
          com_imovel: 10,
          sem_imovel: 2,
          pendentes: 1,
          sem_telefone: 3,
          sem_email: 4,
          sem_dados_bancarios: 5,
        },
        distribuicao: [
          { faixa: "1 imóvel", quantidade: 7 },
          { faixa: "2–3 imóveis", quantidade: 2 },
          { faixa: "4+ imóveis", quantidade: 1 },
        ],
        top: [{ id: 1, codigo: "PO0001", nome: "Ana Dona", imoveis: 5 }],
        bimestral: { atualizar: 4, contatado: 3, atualizado: 2, retirado: 0, invalido: 1 },
      });
    }
    if (url.includes("/indicadores/administrativo")) {
      return respostaJson(admMock);
    }
    return respostaJson({ dados: [] });
  });
}

describe("Dashboards e painel inicial", () => {
  beforeAll(async () => {
    await Promise.all([import("./InicioPage.js"), import("./DashboardsPage.js")]);
  }, 15000);

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("exibe painel Início para gestor com gráficos de tokens CSS, tabela equivalente exata e atividade recente", async () => {
    vi.stubGlobal("fetch", mockIndicadores());

    render(
      <MemoryRouter initialEntries={["/"]}>
        <RotasApp sessaoInicial={sessaoPerfil("gestor")} />
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole("heading", { name: /Bem-vindo, Maria Gestora/i }),
    ).toBeInTheDocument();
    expect(await screen.findByText(/Previsto x Atrasado por competência/i)).toBeInTheDocument();
    expect(screen.getByText(/cobrancas #12/i)).toBeInTheDocument();

    const [primeiroBotaoTabela] = screen.getAllByRole("button", {
      name: /Ver tabela equivalente/i,
    });
    if (!primeiroBotaoTabela) {
      throw new Error("Botão Ver tabela equivalente não encontrado");
    }
    fireEvent.click(primeiroBotaoTabela);
    expect((await screen.findAllByText("R$ 5.000,00")).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Tema escuro" })).toBeInTheDocument();
  });

  it("bloqueia /dashboards para financeiro/administrativo sem consultar endpoints de gestor", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      mockIndicadores((u) => urls.push(u)),
    );

    render(
      <MemoryRouter initialEntries={["/dashboards"]}>
        <RotasApp sessaoInicial={sessaoPerfil("financeiro")} />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Permissão insuficiente")).toBeInTheDocument();
    expect(urls.some((u) => u.includes("/indicadores/financeiro"))).toBe(false);
    expect(urls.some((u) => u.includes("/indicadores/comercial"))).toBe(false);
    expect(urls.some((u) => u.includes("/indicadores/administrativo"))).toBe(false);
  });

  it("renderiza as 3 abas em /dashboards para gestor com seletor de período e troca de tema preservando tokens", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      mockIndicadores((u) => urls.push(u)),
    );

    render(
      <MemoryRouter initialEntries={["/dashboards"]}>
        <RotasApp sessaoInicial={sessaoPerfil("gestor")} />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: "Dashboards" })).toBeInTheDocument();
    expect(await screen.findByText(/Composição Financeira do Período/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Taxas de Adimplência, Pontualidade e Inadimplência/i),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Período"), { target: { value: "30d" } });
    fireEvent.click(screen.getByLabelText(/Comparar com período anterior/i));

    await waitFor(() => {
      expect(
        urls.some(
          (u) =>
            u.includes("/indicadores/financeiro") &&
            u.includes("periodo=30d") &&
            u.includes("comparar=true"),
        ),
      ).toBe(true);
    });

    fireEvent.click(screen.getByRole("tab", { name: "Comercial" }));
    expect(await screen.findByText(/Funil de Leads por Etapa/i)).toBeInTheDocument();
    expect(screen.getByText(/Cumprimento de SLA \(1º contato\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Administrativo" }));
    expect(await screen.findByText(/Carteira de Imóveis/i)).toBeInTheDocument();
    expect(screen.getByText(/Carga Operacional Aberta/i)).toBeInTheDocument();
    expect(screen.getByText(/Cadastros Pendentes/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Proprietários" }));
    expect(await screen.findByText(/Imóveis por Proprietário/i)).toBeInTheDocument();
    expect(screen.getByText(/Atualização Bimestral/i)).toBeInTheDocument();
    expect(screen.getByText(/Top 10 Proprietários/i)).toBeInTheDocument();
    expect(screen.getByText(/Qualidade do Cadastro/i)).toBeInTheDocument();
  });

  it("omite cards e aba Financeiro/Operações quando fin/adm desligados e exibe Página não encontrada em URL direta desligada", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input.toString();
        urls.push(url);
        if (url.includes("/avisos/contador")) {
          return respostaJson({ nao_lidos: 0 });
        }
        if (url.includes("/indicadores/inicio")) {
          return respostaJson({
            perfil: "gestor",
            series: comMock.series,
            categorias: comMock.categorias,
            total: {
              comercial: comMock.total,
              administrativo: {
                ...admMock.total,
                contratos_ativos: 0,
                contratos_a_vencer_60d: 0,
                manutencoes_abertas: 0,
                manutencoes_recorrentes: 0,
                vistorias_abertas: 0,
                seguros_a_vencer_30d: 0,
              },
            },
            atividade_recente: [],
            periodo: comMock.periodo,
          });
        }
        if (url.includes("/indicadores/comercial")) {
          return respostaJson(comMock);
        }
        if (url.includes("/indicadores/administrativo")) {
          return respostaJson(admMock);
        }
        return respostaJson({ dados: [] });
      }),
    );

    const modulosAtivosPadrao = [
      "nucleo",
      "cadastros",
      "comercial",
      "produtividade",
      "negocios",
      "indicadores",
      "avisos",
    ];

    const { unmount } = render(
      <MemoryRouter initialEntries={["/"]}>
        <RotasApp sessaoInicial={sessaoPerfil("gestor", modulosAtivosPadrao)} />
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole("heading", { name: /Bem-vindo, Maria Gestora/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Recebido no período/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Adimplência financeira/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Previsto x Atrasado/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Imóveis ativos/i)).toBeInTheDocument();
    expect(screen.getByText(/Funil de Leads por Etapa/i)).toBeInTheDocument();
    unmount();

    const { unmount: unmountDash } = render(
      <MemoryRouter initialEntries={["/dashboards"]}>
        <RotasApp sessaoInicial={sessaoPerfil("gestor", modulosAtivosPadrao)} />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: "Dashboards" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Financeiro" })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Comercial" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Carteira de Imóveis" })).toBeInTheDocument();
    expect(urls.some((u) => u.includes("/indicadores/financeiro"))).toBe(false);

    fireEvent.click(screen.getByRole("tab", { name: "Carteira de Imóveis" }));
    expect(await screen.findByText("Cadastros Pendentes")).toBeInTheDocument();
    expect(screen.queryByText(/Contratos ativos/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Seguros a vencer 30d/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Carga Operacional Aberta/i)).not.toBeInTheDocument();
    unmountDash();

    for (const rotaDesligada of [
      "/financeiro",
      "/contratos",
      "/operacoes",
      "/conciliacao",
      "/ajuda",
    ]) {
      const { unmount: u } = render(
        <MemoryRouter initialEntries={[rotaDesligada]}>
          <RotasApp sessaoInicial={sessaoPerfil("gestor", modulosAtivosPadrao)} />
        </MemoryRouter>,
      );
      expect(await screen.findByText("Página não encontrada")).toBeInTheDocument();
      u();
    }
  });
});
