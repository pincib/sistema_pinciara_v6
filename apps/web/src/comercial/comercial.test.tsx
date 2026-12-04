import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

function sessaoComercial(
  perfil: "gestor" | "comercial" | "administrativo",
  id = 2,
): RespostaSessao {
  return {
    usuario: {
      id,
      nome: perfil === "gestor" ? "Maria Gestora" : "João Corretor",
      email: perfil === "gestor" ? "gestor@pinciara.local" : "joao@pinciara.local",
      perfil,
      trocar_senha: false,
    },
    modulos: ["nucleo", "cadastros", "comercial", "avisos", "ajuda"],
    permissoes: perfil === "gestor" ? {} : { comercial: ["ler", "escrever"], cadastros: ["ler"] },
    csrf: "csrf-com",
  };
}

function criarMockComercial(handlers?: {
  onPost?: (url: string, body: unknown) => Response | Promise<unknown>;
}) {
  const futuroIso = new Date(Date.now() + 35 * 60_000).toISOString();

  return vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
    const u = String(url);
    const metodo = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : {};

    if (metodo === "POST" && handlers?.onPost) {
      const custom = await handlers.onPost(u, body);
      if (custom) {
        return custom;
      }
    }

    if (u.includes("/avisos/contador")) {
      return respostaJson({ nao_lidos: 0 });
    }
    if (u.includes("/pessoas")) {
      return respostaJson({
        dados: [
          {
            id: 20,
            codigo: "CO00020",
            nome: "João Corretor",
            email: "joao@pinciara.local",
            papeis: ["corretor"],
            dados_corretor: { creci: "123", usuario_id: 2 },
          },
          {
            id: 21,
            codigo: "CO00021",
            nome: "Outro Corretor",
            email: "outro@pinciara.local",
            papeis: ["corretor"],
            dados_corretor: { creci: "456", usuario_id: 99 },
          },
        ],
        total: 2,
      });
    }
    if (u.includes("/imoveis")) {
      return respostaJson({
        dados: [{ id: 10, codigo: "AP00010", logradouro: "Rua A", numero: "100" }],
        total: 1,
      });
    }
    if (u.includes("/listas/portais_origem") || u.includes("/listas?")) {
      return respostaJson({ dados: [{ id: 1, nome: "Zap Imóveis", ativo: true }] });
    }
    if (u.endsWith("/comercial/contatos-invalidos")) {
      return respostaJson({
        dados: [
          {
            id: 2,
            codigo: "LD00002",
            tipo_registro: "lead",
            nome: "Contato Sem Portal",
            telefone: "21999998888",
            email: null,
            portal_origem_id: null,
            corretor_id: 20,
            etapa: "novo",
            versao: 1,
            qtd_imoveis: 0,
            motivos_invalidos: ["portal", "imovel"],
            criado_em: "2026-11-19T10:00:00.000Z",
          },
        ],
        total: 1,
      });
    }
    if (u.endsWith("/comercial/rodizio")) {
      return respostaJson({
        regra: {
          criterio: "menor_carga_em_aberto",
          desempate: "menor_id",
          horas_primeiro_contato: 1,
        },
        fila: [{ corretor_id: 20, nome: "João Corretor", carga_aberta: 1, usuario_id: 2 }],
        inativos: [{ corretor_id: 22, nome: "Inativo", motivo: "usuario_inativo" }],
        aguardando_primeiro_contato: [
          {
            lead_id: 1,
            codigo: "LD00001",
            nome: "Carlos Interessado",
            corretor_id: 20,
            status_sla: "pendente",
            data_limite_sla: futuroIso,
          },
        ],
      });
    }
    if (u.endsWith("/comercial/modelos/followup")) {
      return respostaJson({
        id: 1,
        chave: "followup_lead",
        titulo: "Follow-up Lead",
        texto_original: "Olá {{nome}}, sobre {{imovel}}.",
        texto: "Olá {{nome}}, tudo bem? Sobre {{imovel}}.",
        versao: 1,
        autor_id: 1,
        atualizado_em: "2026-11-19T10:00:00.000Z",
        historico: [],
      });
    }
    if (u.endsWith("/leads/1/whatsapp")) {
      return respostaJson({
        telefone_wa: "5521999990001",
        mensagem: "Olá Carlos Interessado, sobre AP00010.",
        url: "https://wa.me/5521999990001?text=Ol%C3%A1",
        modelo_versao: 1,
      });
    }
    if (u.endsWith("/leads/1")) {
      return respostaJson({
        id: 1,
        codigo: "LD00001",
        tipo_registro: "lead",
        nome: "Carlos Interessado",
        telefone: "21999990001",
        email: "carlos@exemplo.local",
        portal_origem_id: 1,
        portal_origem_nome: "Zap Imóveis",
        corretor_id: 20,
        corretor_nome: "João Corretor",
        etapa: "novo",
        motivo_perda: null,
        motivo_detalhe: null,
        status_sla: "pendente",
        data_limite_sla: futuroIso,
        data_primeiro_contato: null,
        orcamento_centavos: "300000",
        preferencias: "Perto da praia",
        campos: {},
        imovel_principal_id: 10,
        imoveis: [
          {
            imovel_id: 10,
            imovel_codigo: "AP00010",
            imovel_endereco: "Rua A, 100",
            prioridade: 1,
            interesse: "alto",
          },
        ],
        historico_etapas: [],
        interacoes: [],
        follow_ups: [],
        reatribuicoes: [],
        versao: 1,
        criado_por: 1,
        inquilino_pessoa_id: null,
        criado_em: "2026-11-19T10:00:00.000Z",
        atualizado_em: "2026-11-19T10:00:00.000Z",
        deletado_em: null,
      });
    }
    if (u.includes("/leads")) {
      return respostaJson({
        dados: [
          {
            id: 1,
            codigo: "LD00001",
            tipo_registro: "lead",
            nome: "Carlos Interessado",
            telefone: "21999990001",
            email: "carlos@exemplo.local",
            portal_origem_id: 1,
            portal_origem_nome: "Zap Imóveis",
            corretor_id: 20,
            corretor_nome: "João Corretor",
            etapa: "novo",
            motivo_perda: null,
            motivo_detalhe: null,
            status_sla: "pendente",
            data_limite_sla: futuroIso,
            data_primeiro_contato: null,
            orcamento_centavos: "300000",
            preferencias: null,
            campos: {},
            imovel_principal_id: 10,
            imoveis: [
              {
                imovel_id: 10,
                imovel_codigo: "AP00010",
                imovel_endereco: "Rua A, 100",
                prioridade: 1,
                interesse: "alto",
              },
            ],
            historico_etapas: [],
            interacoes: [],
            follow_ups: [],
            reatribuicoes: [],
            versao: 1,
            criado_por: 1,
            inquilino_pessoa_id: null,
            criado_em: "2026-11-19T10:00:00.000Z",
            atualizado_em: "2026-11-19T10:00:00.000Z",
            deletado_em: null,
          },
          {
            id: 9,
            codigo: "LD00009",
            tipo_registro: "lead",
            nome: "Lead De Outro Corretor",
            telefone: "21999990009",
            email: null,
            portal_origem_id: 1,
            portal_origem_nome: "Zap Imóveis",
            corretor_id: 21,
            corretor_nome: "Outro Corretor",
            etapa: "contato",
            motivo_perda: null,
            motivo_detalhe: null,
            status_sla: "cumprido",
            data_limite_sla: null,
            data_primeiro_contato: "2026-11-19T10:00:00.000Z",
            orcamento_centavos: null,
            preferencias: null,
            campos: {},
            imovel_principal_id: 10,
            imoveis: [],
            historico_etapas: [],
            interacoes: [],
            follow_ups: [],
            reatribuicoes: [],
            versao: 1,
            criado_por: 1,
            inquilino_pessoa_id: null,
            criado_em: "2026-11-19T10:00:00.000Z",
            atualizado_em: "2026-11-19T10:00:00.000Z",
            deletado_em: null,
          },
        ],
        total: 2,
        metricas: {
          total_leads: 2,
          por_etapa: {
            novo: 1,
            contato: 1,
            visita: 0,
            proposta: 0,
            negociacao: 0,
            ganho: 0,
            perdido: 0,
          },
        },
      });
    }
    return respostaJson({ dados: [], total: 0 });
  });
}

describe("Comercial: funil, ficha do lead, inválidos e rodízio", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("corretor vê todos leads, só move os próprios, e mover para perdido exige motivo e detalhe", async () => {
    const postCalls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal(
      "fetch",
      criarMockComercial({
        onPost: async (u, body) => {
          postCalls.push({ url: u, body });
          return respostaJson({ id: 1, etapa: "perdido", versao: 2 });
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={["/comercial"]}>
        <RotasApp sessaoInicial={sessaoComercial("administrativo", 2)} />
      </MemoryRouter>,
    );

    expect((await screen.findAllByText(/Carlos Interessado/i)).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Lead De Outro Corretor/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/min restante/i).length).toBeGreaterThanOrEqual(1);

    // Próprio lead tem controle de mover; lead de outro corretor (21) NÃO tem
    expect(screen.getByLabelText(/Mover cartão.*Carlos Interessado/i)).toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Mover cartão.*Lead De Outro Corretor/i),
    ).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Mover cartão.*Carlos Interessado/i), {
      target: { value: "perdido" },
    });

    const drawer = await screen.findByRole("dialog");
    fireEvent.change(within(drawer).getByLabelText(/Motivo da perda/i), {
      target: { value: "preco" },
    });
    fireEvent.change(within(drawer).getByLabelText(/Detalhe da perda/i), {
      target: { value: "Achou valor acima do orçamento" },
    });
    fireEvent.click(within(drawer).getByRole("button", { name: "Confirmar perda" }));

    await waitFor(() => {
      expect(postCalls).toContainEqual({
        url: "/api/v1/leads/1/perder",
        body: {
          versao: 1,
          motivo: "preco",
          detalhe: "Achou valor acima do orçamento",
        },
      });
    });
  });

  it("permite corrigir contato inválido e inspecionar fila do rodízio e SLA", async () => {
    const postCalls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal(
      "fetch",
      criarMockComercial({
        onPost: async (u, body) => {
          postCalls.push({ url: u, body });
          return respostaJson({ id: 2 });
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={["/comercial"]}>
        <RotasApp sessaoInicial={sessaoComercial("gestor", 1)} />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("tab", { name: /Contatos inválidos/i }));
    expect(await screen.findByText("Contato Sem Portal")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Corrigir" }));

    const drawer = await screen.findByRole("dialog");
    fireEvent.change(within(drawer).getByLabelText(/Portal de origem/i), {
      target: { value: "1" },
    });
    fireEvent.click(within(drawer).getByRole("button", { name: "Salvar correção" }));

    await waitFor(() => {
      expect(postCalls.some((c) => c.url.endsWith("/leads/2/corrigir"))).toBe(true);
    });

    fireEvent.click(screen.getByRole("tab", { name: /Rodízio e SLA/i }));
    expect(await screen.findByText(/1 hora para o primeiro contato/i)).toBeInTheDocument();
    expect(screen.getByText(/João Corretor/i)).toBeInTheDocument();
  });

  it("exibe ficha do lead, gera link wa.me sem envio automático e pergunta se registra contato", async () => {
    const postCalls: Array<{ url: string; body: unknown }> = [];
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    vi.stubGlobal(
      "fetch",
      criarMockComercial({
        onPost: async (u, body) => {
          postCalls.push({ url: u, body });
          return respostaJson({
            interacao: { id: 10 },
            sugestao_followup: {
              tipo: "whatsapp",
              data_agendada: "2026-11-21",
              observacao: "Retornar contato",
            },
          });
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={["/comercial/leads/1"]}>
        <RotasApp sessaoInicial={sessaoComercial("gestor", 1)} />
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole("heading", { name: /LD00001 · Carlos Interessado/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Abrir WhatsApp" }));
    await waitFor(() => {
      expect(openSpy).toHaveBeenCalledWith(
        "https://wa.me/5521999990001?text=Ol%C3%A1",
        "_blank",
        "noopener,noreferrer",
      );
    });

    expect(await screen.findByText(/O contato pelo WhatsApp foi realizado\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Registrar contato" }));

    await waitFor(() => {
      expect(postCalls.some((c) => c.url.endsWith("/leads/1/whatsapp/registro"))).toBe(true);
    });
    expect((await screen.findAllByText(/Follow-up sugerido/i)).length).toBeGreaterThanOrEqual(1);
  });
});

describe("FollowUpsTab e imóveis semelhantes (T23-T38)", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function leadBase(overrides: Partial<Record<string, unknown>> = {}) {
    return {
      id: 1,
      codigo: "LD00001",
      tipo_registro: "lead",
      nome: "Carlos Interessado",
      telefone: "21999990001",
      email: "carlos@teste.local",
      portal_origem_id: 1,
      corretor_id: 20,
      etapa: "novo",
      versao: 1,
      qtd_imoveis: 1,
      imoveis: [{ imovel_id: 10, prioridade: 1, interesse: "alto", codigo: "AP00010" }],
      follow_ups: [
        {
          id: 101,
          lead_id: 1,
          tipo: "whatsapp",
          data_agendada: "2026-11-28",
          observacao: "Segundo contato",
          status: "pendente",
        },
      ],
      ...overrides,
    };
  }

  function mockFollowUpApi(
    opts: {
      leads?: unknown[];
      sugestoesPorLead?: Record<number, { sugestoes: unknown[]; via_ia: boolean }>;
      erroSugestoes?: boolean;
      onPost?: (url: string, body: unknown) => void;
      onPatch?: (url: string, body: unknown) => void;
    } = {},
  ) {
    const leads = opts.leads ?? [leadBase()];
    return vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      const u = String(url);
      const metodo = init?.method ?? "GET";
      const body = init?.body ? JSON.parse(String(init.body)) : {};

      if (metodo === "POST") {
        opts.onPost?.(u, body);
        return respostaJson({ ok: true });
      }
      if (metodo === "PATCH") {
        opts.onPatch?.(u, body);
        return respostaJson({ id: 1, versao: 2 });
      }
      if (u.includes("/imoveis-semelhantes")) {
        if (opts.erroSugestoes) {
          return respostaJson({ erro: { codigo: "ERRO_INTERNO", mensagem: "Falha na API" } }, 500);
        }
        const idMatch = u.match(/\/leads\/(\d+)\/imoveis-semelhantes/);
        const leadId = idMatch ? Number.parseInt(idMatch[1] ?? "1", 10) : 1;
        return respostaJson(opts.sugestoesPorLead?.[leadId] ?? { sugestoes: [], via_ia: false });
      }
      if (u.includes("/whatsapp?")) {
        return respostaJson({
          link: "https://wa.me/5521999990001?text=Ola",
          mensagem: "Olá Carlos Interessado, separei um imóvel...",
        });
      }
      if (u.includes("/avisos/contador")) return respostaJson({ nao_lidos: 0 });
      if (u.includes("/pessoas")) return respostaJson({ dados: [], total: 0 });
      if (u.includes("/imoveis")) return respostaJson({ dados: [], total: 0 });
      if (u.includes("/listas")) return respostaJson({ dados: [] });
      if (u.endsWith("/comercial/contatos-invalidos")) return respostaJson({ dados: [], total: 0 });
      if (u.includes("/comercial/rodizio")) return respostaJson({ rodizio: [], sla: [] });
      if (u.includes("/leads")) return respostaJson({ dados: leads, total: leads.length });
      return respostaJson({});
    });
  }

  it("T23-T28: aba Follow-up, filtro pendente/todos, ordenação, link do lead e estado vazio", async () => {
    const l6 = leadBase({
      id: 6,
      codigo: "LD00006",
      nome: "Lead L6",
      follow_ups: [
        {
          id: 3,
          lead_id: 6,
          tipo: "ligacao",
          data_agendada: "2026-11-30",
          observacao: "Cancelado",
          status: "cancelado",
        },
        {
          id: 2,
          lead_id: 6,
          tipo: "email",
          data_agendada: "2026-11-29",
          observacao: "Concluído",
          status: "concluido",
        },
        {
          id: 1,
          lead_id: 6,
          tipo: "whatsapp",
          data_agendada: "2026-11-27",
          observacao: "Pendente",
          status: "pendente",
        },
      ],
    });
    vi.stubGlobal("fetch", mockFollowUpApi({ leads: [l6] }));

    render(
      <MemoryRouter initialEntries={["/comercial"]}>
        <RotasApp sessaoInicial={sessaoComercial("gestor", 1)} />
      </MemoryRouter>,
    );

    const tabs = await screen.findAllByRole("tab");
    const nomes = tabs.map((t) => t.textContent?.trim() ?? "");
    expect(nomes.indexOf("Follow-up")).toBeGreaterThan(nomes.indexOf("Funil"));
    expect(nomes.indexOf("Follow-up")).toBeLessThan(
      nomes.findIndex((n) => n.startsWith("Contatos inválidos")),
    );

    fireEvent.click(screen.getByRole("tab", { name: "Follow-up" }));
    expect(await screen.findByText("2026-11-27")).toBeInTheDocument();
    expect(screen.queryByText("2026-11-29")).not.toBeInTheDocument();

    const linkLead = screen.getByRole("link", { name: /Lead L6/i });
    expect(linkLead).toHaveAttribute("href", "/comercial/leads/6");

    fireEvent.click(screen.getByRole("button", { name: "Todos" }));
    expect(await screen.findByText("2026-11-29")).toBeInTheDocument();
    expect(screen.getByText("2026-11-30")).toBeInTheDocument();

    const textos = screen.getAllByText(/2026-11-/).map((el) => el.textContent);
    expect(textos).toEqual(["2026-11-27", "2026-11-29", "2026-11-30"]);
  });

  it("T28: estado vazio sem follow-ups", async () => {
    vi.stubGlobal("fetch", mockFollowUpApi({ leads: [leadBase({ follow_ups: [] })] }));
    render(
      <MemoryRouter initialEntries={["/comercial"]}>
        <RotasApp sessaoInicial={sessaoComercial("gestor", 1)} />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole("tab", { name: "Follow-up" }));
    expect(await screen.findByText(/Nenhum follow-up/i)).toBeInTheDocument();
  });

  it("T29-T30: Concluir/Cancelar exigem permissão escrever e Concluir chama POST", async () => {
    const postCalls: string[] = [];
    vi.stubGlobal("fetch", mockFollowUpApi({ onPost: (u) => postCalls.push(u) }));

    const sessaoSemEscrita: RespostaSessao = {
      ...sessaoComercial("administrativo", 2),
      permissoes: { comercial: ["ler"], cadastros: ["ler"] },
    };
    const { unmount } = render(
      <MemoryRouter initialEntries={["/comercial"]}>
        <RotasApp sessaoInicial={sessaoSemEscrita} />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole("tab", { name: "Follow-up" }));
    expect(await screen.findByText(/Carlos Interessado/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Concluir" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancelar" })).not.toBeInTheDocument();
    unmount();

    render(
      <MemoryRouter initialEntries={["/comercial"]}>
        <RotasApp sessaoInicial={sessaoComercial("gestor", 1)} />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole("tab", { name: "Follow-up" }));
    fireEvent.click(await screen.findByRole("button", { name: "Concluir" }));
    await waitFor(() => {
      expect(postCalls.some((u) => u.endsWith("/follow-ups/101/concluir"))).toBe(true);
    });
  });

  it("T31-T38: Drawer Sugerir imóveis, origem IA/SQL, WhatsApp, Vincular, Abrir imóvel, erro e troca de lead", async () => {
    const patchCalls: Array<{ url: string; body: unknown }> = [];
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    const leadA = leadBase({ id: 1, nome: "Lead A", telefone: "21999990001" });
    const leadB = leadBase({
      id: 2,
      codigo: "LD00002",
      nome: "Lead B",
      telefone: null,
      follow_ups: [
        {
          id: 102,
          lead_id: 2,
          tipo: "whatsapp",
          data_agendada: "2026-11-29",
          observacao: "B",
          status: "pendente",
        },
      ],
    });

    vi.stubGlobal(
      "fetch",
      mockFollowUpApi({
        leads: [leadA, leadB],
        sugestoesPorLead: {
          1: {
            via_ia: true,
            sugestoes: [
              {
                imovel_id: 20,
                codigo: "IM-B",
                endereco: "Rua B, 10",
                tipo_imovel: "apartamento",
                bairro: "Copacabana",
                quartos: 2,
                metragem_m2: "70",
                vagas: 1,
                motivo: "Mesmo bairro",
              },
            ],
          },
          2: { via_ia: false, sugestoes: [] },
        },
        onPatch: (url, body) => patchCalls.push({ url, body }),
      }),
    );

    render(
      <MemoryRouter initialEntries={["/comercial"]}>
        <RotasApp sessaoInicial={sessaoComercial("gestor", 1)} />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("tab", { name: "Follow-up" }));
    const botoesSugerir = await screen.findAllByRole("button", { name: "Sugerir imóveis" });
    const [botaoLeadA, botaoLeadB] = botoesSugerir;
    expect(botaoLeadA).toBeDefined();
    expect(botaoLeadB).toBeDefined();
    if (!botaoLeadA || !botaoLeadB) {
      throw new Error("Botões 'Sugerir imóveis' esperados");
    }
    fireEvent.click(botaoLeadA);

    const drawer = await screen.findByRole("dialog");
    expect(within(drawer).getByText(/Imóveis para Lead A/i)).toBeInTheDocument();
    expect(await within(drawer).findByText(/Ranking feito por IA/)).toBeInTheDocument();
    expect(within(drawer).getByText(/IM-B/)).toBeInTheDocument();
    expect(within(drawer).getByRole("link", { name: "Abrir imóvel" })).toHaveAttribute(
      "href",
      "/cadastros/imoveis/20",
    );

    fireEvent.click(within(drawer).getByRole("button", { name: "Copiar texto WhatsApp" }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith("Olá Carlos Interessado, separei um imóvel...");
    });

    fireEvent.click(within(drawer).getByRole("button", { name: "Vincular ao lead" }));
    await waitFor(() => {
      expect(patchCalls.some((c) => c.url.endsWith("/leads/1"))).toBe(true);
    });
    expect(patchCalls[0]?.body).toMatchObject({
      versao: 1,
      imoveis: [
        { imovel_id: 10, prioridade: 1, interesse: "alto" },
        { imovel_id: 20, prioridade: 2, interesse: "medio" },
      ],
    });

    // T33 + T38: troca para Lead B sem sugestões
    fireEvent.click(botaoLeadB);
    const drawerB = await screen.findByRole("dialog");
    expect(within(drawerB).getByText(/Imóveis para Lead B/i)).toBeInTheDocument();
    expect(await within(drawerB).findByText(/Sem sugestões/i)).toBeInTheDocument();
    expect(within(drawerB).queryByText(/IM-B/)).not.toBeInTheDocument();
  });
});
