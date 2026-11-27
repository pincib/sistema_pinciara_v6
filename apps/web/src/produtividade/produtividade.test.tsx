import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

function sessaoProd(perfil: "gestor" | "comercial" = "gestor"): RespostaSessao {
  return {
    usuario: {
      id: perfil === "gestor" ? 1 : 2,
      nome: perfil === "gestor" ? "Maria Gestora" : "Ana Comercial",
      email: `${perfil}@pinciara.local`,
      perfil,
      trocar_senha: false,
    },
    modulos: ["nucleo", "produtividade", "avisos", "ajuda"],
    permissoes: perfil === "gestor" ? {} : { produtividade: ["ler", "escrever"] },
    csrf: "csrf-prod",
  };
}

function mockProdutividade(handlers?: {
  onPost?: (url: string, body: unknown) => Response | Promise<unknown>;
  onPatch?: (url: string, body: unknown) => Response | Promise<unknown>;
}) {
  const hoje = new Date().toISOString().slice(0, 10);

  return vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
    const u = String(url);
    const metodo = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : {};

    if (metodo === "POST" && handlers?.onPost) {
      const r = await handlers.onPost(u, body);
      if (r) {
        return r;
      }
    }
    if (metodo === "PATCH" && handlers?.onPatch) {
      const r = await handlers.onPatch(u, body);
      if (r) {
        return r;
      }
    }

    if (u.includes("/avisos/contador")) {
      return respostaJson({ nao_lidos: 0 });
    }
    if (u.endsWith("/kanban/quadros")) {
      return respostaJson({
        dados: [{ id: 1, nome: "Operacional Diário", tipo: "tarefas" }],
      });
    }
    if (u.endsWith("/kanban/quadros/1")) {
      return respostaJson({
        id: 1,
        nome: "Operacional Diário",
        tipo: "tarefas",
        imovel_id: null,
        criado_por: 1,
        criado_em: "2026-11-19T10:00:00.000Z",
        atualizado_em: "2026-11-19T10:00:00.000Z",
        colunas: [
          {
            id: 10,
            quadro_id: 1,
            nome: "A fazer",
            posicao: "100000",
            regra: null,
            cards: [
              {
                id: 55,
                quadro_id: 1,
                coluna_id: 10,
                titulo: "Conferir chaves AP00010",
                descricao: null,
                responsavel_id: 1,
                prazo: hoje,
                prioridade: "alta",
                imovel_id: null,
                lead_id: null,
                motivo_perda: null,
                posicao: "100000",
                versao: 1,
                campos: {},
                checklist: [
                  { id: 1, card_id: 55, texto: "Pegar cópia", feito: false, posicao: "100" },
                ],
                criado_por: 1,
                criado_em: "2026-11-19T10:00:00.000Z",
                atualizado_em: "2026-11-19T10:00:00.000Z",
              },
            ],
          },
          {
            id: 11,
            quadro_id: 1,
            nome: "Concluído",
            posicao: "200000",
            regra: null,
            cards: [],
          },
        ],
      });
    }
    if (u.includes("/agenda/eventos")) {
      return respostaJson({
        dados: [
          {
            id: 200,
            usuario_id: 1,
            titulo: "Visita guiada no apartamento",
            descricao: null,
            inicio: `${hoje}T14:00:00.000Z`,
            fim: `${hoje}T15:00:00.000Z`,
            dia_inteiro: false,
            visibilidade: "publico",
            visivel_perfis: [],
            participante_ids: [],
            imovel_id: null,
            lead_id: null,
            regra_recorrencia: null,
            recorrencia_n: null,
            serie_id: null,
            origem: "visita",
            origem_ref: null,
            criado_por: 1,
            criado_em: "2026-11-19T10:00:00.000Z",
            atualizado_em: "2026-11-19T10:00:00.000Z",
          },
        ],
        total: 1,
      });
    }
    if (u.endsWith("/notas/7/versoes")) {
      return respostaJson({
        dados: [
          {
            id: 1,
            nota_id: 7,
            versao: 1,
            titulo: "Procedimento de Vistoria",
            conteudo: {
              type: "doc",
              content: [{ type: "paragraph", content: [{ type: "text", text: "Versão inicial" }] }],
            },
            criado_por: 1,
            criado_em: "2026-11-18T10:00:00.000Z",
          },
        ],
      });
    }
    if (u.includes("/notas")) {
      const nota = {
        id: 7,
        parent_id: null,
        titulo: "Procedimento de Vistoria",
        conteudo: {
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text: "Checklist padrão" }] }],
        },
        favorita: true,
        estado: "ativa",
        arquivado_em: null,
        imovel_id: null,
        versao: 2,
        posicao: "1000000000",
        criado_por: 1,
        deletado_em: null,
        criado_em: "2026-11-19T10:00:00.000Z",
        atualizado_em: "2026-11-19T10:00:00.000Z",
      };
      return respostaJson({
        dados: [nota],
        arvore: [{ ...nota, filhos: [] }],
      });
    }
    if (u.endsWith("/tabelas-livres/3/linhas")) {
      return respostaJson({
        dados: [
          {
            id: 90,
            tabela_id: 3,
            dados: { item: "Medidor luz", leitura: 450 },
            versao: 1,
            criado_por: 1,
            criado_em: "2026-11-19T10:00:00.000Z",
            atualizado_em: "2026-11-19T10:00:00.000Z",
          },
        ],
      });
    }
    if (u.endsWith("/tabelas-livres/3")) {
      return respostaJson({
        id: 3,
        nome: "Leitura de Medidores",
        esquema: [
          { id: "item", nome: "Item", tipo: "texto", opcoes: [], ativa: true },
          { id: "leitura", nome: "Leitura", tipo: "inteiro", opcoes: [], ativa: true },
        ],
        colunas_ativas: [
          { id: "item", nome: "Item", tipo: "texto", opcoes: [], ativa: true },
          { id: "leitura", nome: "Leitura", tipo: "inteiro", opcoes: [], ativa: true },
        ],
        colunas_removidas: [],
        imovel_id: null,
        criado_por: 1,
        criado_em: "2026-11-19T10:00:00.000Z",
        atualizado_em: "2026-11-19T10:00:00.000Z",
      });
    }
    if (u.endsWith("/tabelas-livres")) {
      return respostaJson({
        dados: [
          {
            id: 3,
            nome: "Leitura de Medidores",
            esquema: [
              { id: "item", nome: "Item", tipo: "texto", opcoes: [], ativa: true },
              { id: "leitura", nome: "Leitura", tipo: "inteiro", opcoes: [], ativa: true },
            ],
            colunas_ativas: [
              { id: "item", nome: "Item", tipo: "texto", opcoes: [], ativa: true },
              { id: "leitura", nome: "Leitura", tipo: "inteiro", opcoes: [], ativa: true },
            ],
            colunas_removidas: [],
          },
        ],
      });
    }
    return respostaJson({ dados: [] });
  });
}

describe("Produtividade: kanban, agenda, notas e tabelas livres", () => {
  beforeAll(async () => {
    await import("./ProdutividadePage.js");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("move cartão no Kanban por teclado/<select> enviando colunaId e versão", async () => {
    const postCalls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal(
      "fetch",
      mockProdutividade({
        onPost: async (u, body) => {
          postCalls.push({ url: u, body });
          return respostaJson({ id: 55, coluna_id: 11, versao: 2 });
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={["/produtividade"]}>
        <RotasApp sessaoInicial={sessaoProd()} />
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole("heading", { name: "Produtividade" }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(await screen.findByText("Conferir chaves AP00010")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Mover cartão Conferir chaves AP00010/i), {
      target: { value: "11" },
    });

    await waitFor(() => {
      expect(postCalls).toContainEqual({
        url: "/api/v1/kanban/cards/55/mover",
        body: { colunaId: 11, versao: 1 },
      });
    });
  });

  it("cria e troca entre múltiplos quadros no Kanban", async () => {
    window.localStorage.clear();
    const quadrosMock = [{ id: 1, nome: "Operacional Diário", tipo: "tarefas" as const }];
    const postCalls: Array<{ url: string; body: unknown }> = [];

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
        const u = String(url);
        const metodo = init?.method ?? "GET";
        const body = init?.body ? JSON.parse(String(init.body)) : {};

        if (u.includes("/avisos/contador")) {
          return respostaJson({ nao_lidos: 0 });
        }
        if (metodo === "POST" && u.endsWith("/kanban/quadros")) {
          postCalls.push({ url: u, body });
          const novo = { id: 2, nome: body.nome, tipo: body.tipo ?? "tarefas" };
          quadrosMock.push(novo);
          return respostaJson({ ...novo, imovel_id: null, colunas: [] }, 201);
        }
        if (metodo === "POST" && u.endsWith("/kanban/quadros/2/colunas")) {
          return respostaJson({
            id: 20,
            quadro_id: 2,
            nome: body.nome,
            posicao: "1000",
            regra: null,
            cards: [],
          });
        }
        if (u.endsWith("/kanban/quadros")) {
          return respostaJson({ dados: quadrosMock });
        }
        if (u.endsWith("/kanban/quadros/1")) {
          return respostaJson({
            id: 1,
            nome: "Operacional Diário",
            tipo: "tarefas",
            imovel_id: null,
            colunas: [
              { id: 10, quadro_id: 1, nome: "A fazer", posicao: "1000", regra: null, cards: [] },
            ],
          });
        }
        if (u.endsWith("/kanban/quadros/2")) {
          return respostaJson({
            id: 2,
            nome: "Funil Locação",
            tipo: "funil_interno",
            imovel_id: null,
            colunas: [
              { id: 20, quadro_id: 2, nome: "A fazer", posicao: "1000", regra: null, cards: [] },
            ],
          });
        }
        return respostaJson({ dados: [] });
      }),
    );

    render(
      <MemoryRouter initialEntries={["/produtividade"]}>
        <RotasApp sessaoInicial={sessaoProd()} />
      </MemoryRouter>,
    );

    expect(await screen.findByLabelText("Quadro ativo")).toHaveValue("1");
    fireEvent.click(screen.getByRole("button", { name: "Novo quadro" }));
    const drawer = await screen.findByRole("dialog");
    fireEvent.change(within(drawer).getByLabelText(/Nome do quadro/i), {
      target: { value: "Funil Locação" },
    });
    fireEvent.change(within(drawer).getByLabelText(/Tipo/i), {
      target: { value: "funil_interno" },
    });
    fireEvent.click(within(drawer).getByRole("button", { name: "Criar quadro" }));

    await waitFor(() => {
      expect(postCalls).toContainEqual({
        url: "/api/v1/kanban/quadros",
        body: { nome: "Funil Locação", tipo: "funil_interno" },
      });
    });
    await waitFor(() => {
      expect(screen.getByLabelText("Quadro ativo")).toHaveValue("2");
    });
  });

  it("alterna visões da Agenda e gera feed ICS revogável", async () => {
    const postCalls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal(
      "fetch",
      mockProdutividade({
        onPost: async (u, body) => {
          postCalls.push({ url: u, body });
          return respostaJson({
            token: "tok-ics-123",
            feed_caminho: "/api/v1/agenda/feed/tok-ics-123.ics",
          });
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={["/produtividade"]}>
        <RotasApp sessaoInicial={sessaoProd("comercial")} />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("tab", { name: /Agenda/i }));
    expect(await screen.findByText("Visita guiada no apartamento")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Mês" }));
    fireEvent.click(screen.getByRole("button", { name: "Dia" }));

    fireEvent.click(screen.getByRole("button", { name: /Gerar ou revogar link de calendário/i }));
    await waitFor(() => {
      expect(postCalls.some((c) => c.url.endsWith("/agenda/token/revogar"))).toBe(true);
    });
    expect(
      await screen.findByDisplayValue(/\/api\/v1\/agenda\/feed\/tok-ics-123/i),
    ).toBeInTheDocument();
  });

  it("exibe árvore de notas com editor Tiptap salvando JSON e histórico de versões", async () => {
    const patchCalls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal(
      "fetch",
      mockProdutividade({
        onPatch: async (u, body) => {
          patchCalls.push({ url: u, body });
          return respostaJson({ id: 7, versao: 3 });
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={["/produtividade"]}>
        <RotasApp sessaoInicial={sessaoProd()} />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("tab", { name: /Notas em blocos/i }));
    const treeItem = await screen.findByRole("treeitem", { name: "Procedimento de Vistoria" });
    fireEvent.click(treeItem);

    expect(await screen.findByDisplayValue("Procedimento de Vistoria")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Salvar nota" }));

    await waitFor(() => {
      const save = patchCalls.find((c) => c.url.endsWith("/notas/7"));
      expect(save).toBeDefined();
      expect((save?.body as { conteudo?: { type?: string } })?.conteudo?.type).toBe("doc");
    });

    fireEvent.click(screen.getByRole("button", { name: /Versões/i }));
    const drawer = await screen.findByRole("dialog");
    expect(await within(drawer).findByText(/Versão 1/i)).toBeInTheDocument();
  });

  it("exibe tabelas livres e executa prévia de importação CSV antes de gravar", async () => {
    const postCalls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal(
      "fetch",
      mockProdutividade({
        onPost: async (u, body) => {
          postCalls.push({ url: u, body });
          if (u.endsWith("/importacao/previa")) {
            return respostaJson({
              total_linhas: 2,
              validas: 1,
              rejeicoes: [{ linha: 3, coluna: "Leitura", motivo: "Inteiro inválido" }],
              previa_linhas: [{ item: "Água", leitura: 120 }],
            });
          }
          return respostaJson({ total_linhas: 2, gravadas: 1, rejeicoes: [] });
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={["/produtividade"]}>
        <RotasApp sessaoInicial={sessaoProd()} />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("tab", { name: /Tabelas livres/i }));
    expect(await screen.findByText("Medidor luz")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Importar CSV" }));
    const drawer = await screen.findByRole("dialog");
    fireEvent.change(within(drawer).getByLabelText(/Conteúdo CSV/i), {
      target: { value: "item;leitura\nÁgua;120\nGás;abc" },
    });
    fireEvent.click(within(drawer).getByRole("button", { name: "Validar prévia" }));

    expect(await within(drawer).findByText(/1 válida\(s\) e 1 rejeição/i)).toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole("button", { name: "Confirmar importação" }));

    await waitFor(() => {
      expect(postCalls.some((c) => c.url.endsWith("/tabelas-livres/3/importacao/gravar"))).toBe(
        true,
      );
    });
  });
});
