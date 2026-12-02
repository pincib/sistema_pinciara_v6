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

function sessaoNegocios(perfil: "gestor" | "comercial" = "gestor"): RespostaSessao {
  return {
    usuario: {
      id: 1,
      nome: "Maria Gestora",
      email: "gestor@pinciara.local",
      perfil,
      trocar_senha: false,
    },
    modulos: ["nucleo", "negocios", "placas", "cadastros", "avisos", "ajuda"],
    permissoes:
      perfil === "gestor" ? {} : { negocios: ["ler", "escrever"], placas: ["ler", "escrever"] },
    csrf: "csrf-negocios",
  };
}

const quadroMockBase = {
  ciclo: {
    id: 5,
    inicio: "2026-10-01",
    duracao_dias: 60,
    fim_previsto: "2026-11-30",
    estado: "aberto",
    dias_restantes: 11,
    vencido: false,
    encerrado_em: null,
    criado_em: "2026-10-01T10:00:00.000Z",
  },
  colunas: {
    atualizar: [
      {
        id: 101,
        ciclo_id: 5,
        proprietario_pessoa_id: 41,
        proprietario_codigo: "PR00041",
        proprietario_nome: "Carlos Silva",
        proprietario_telefone: "21999990001",
        coluna: "atualizar",
        ultimo_contato_em: null,
        ultimo_atualizado_em: null,
        versao: 2,
        total_imoveis_ativos: 2,
        imoveis_inativos: [{ id: 88, codigo: "IM00088", logradouro: "Rua Gavião", numero: "50" }],
      },
    ],
    contatado: [
      {
        id: 102,
        ciclo_id: 5,
        proprietario_pessoa_id: 42,
        proprietario_codigo: "PR00042",
        proprietario_nome: "Ana Souza",
        proprietario_telefone: null,
        coluna: "contatado",
        ultimo_contato_em: "2026-11-10T12:00:00.000Z",
        ultimo_atualizado_em: null,
        versao: 1,
        total_imoveis_ativos: 1,
        imoveis_inativos: [],
      },
    ],
    atualizado: [
      {
        id: 103,
        ciclo_id: 5,
        proprietario_pessoa_id: 43,
        proprietario_codigo: "PR00043",
        proprietario_nome: "João Costa",
        proprietario_telefone: "21988887777",
        coluna: "atualizado",
        ultimo_contato_em: "2026-11-05T10:00:00.000Z",
        ultimo_atualizado_em: "2026-11-06T11:00:00.000Z",
        versao: 1,
        total_imoveis_ativos: 1,
        imoveis_inativos: [],
      },
    ],
    retirado: [],
    invalido: [],
  },
  contadores: { atualizar: 1, contatado: 1, atualizado: 1, retirado: 0, invalido: 0 },
  progresso: { concluidos: 1, total: 3, percentual_pb: 3333 },
};

function stubFetchNegocios(opts?: {
  onGet?: (url: string) => Promise<ReturnType<typeof respostaJson> | null>;
  onPost?: (url: string, body: unknown) => Promise<ReturnType<typeof respostaJson>>;
  onPut?: (url: string, body: unknown) => Promise<ReturnType<typeof respostaJson>>;
  onPatch?: (url: string, body: unknown) => Promise<ReturnType<typeof respostaJson>>;
}) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init?.method ?? "GET").toUpperCase();
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;

    if (url.includes("/avisos/contador")) {
      return respostaJson({ nao_lidos: 0 });
    }
    if (method === "GET") {
      if (opts?.onGet) {
        const custom = await opts.onGet(url);
        if (custom) {
          return custom;
        }
      }
      if (url.endsWith("/negocios/atualizacao/quadro")) {
        return respostaJson(quadroMockBase);
      }
      if (url.endsWith("/negocios/modelos/atualizacao-bimestral")) {
        return respostaJson({
          id: 2,
          chave: "atualizacao_bimestral",
          titulo: "Atualização bimestral",
          texto_original: "Olá {{nome}}, confirma seus imóveis?",
          texto: "Olá {{nome}}, tudo bem? Gostaria de confirmar seus imóveis.",
          versao: 1,
          atualizado_em: "2026-11-01T10:00:00.000Z",
        });
      }
      if (url.includes("/negocios/atualizacao/proprietarios/41/whatsapp")) {
        return respostaJson({
          proprietario_pessoa_id: 41,
          ddi_aplicado: "55",
          ddd_aplicado: null,
          telefone_wa: "5521999990001",
          mensagem: "Olá Carlos Silva, tudo bem? Gostaria de confirmar seus imóveis.",
          url: "https://wa.me/5521999990001?text=Ola",
        });
      }
      if (url.endsWith("/placas/quadro")) {
        return respostaJson({
          colunas: { minimo: [], estoque: [], a_fazer: [], utilizadas: [], manutencao: [] },
          contadores: {
            minimo: 0,
            faltas: 0,
            estoque: 0,
            a_fazer: 0,
            utilizadas: 0,
            manutencao: 0,
          },
        });
      }
      if (url.includes("/placas")) {
        return respostaJson({ dados: [] });
      }
    }
    if (method === "POST" && opts?.onPost) {
      return opts.onPost(url, body);
    }
    if (method === "PUT" && opts?.onPut) {
      return opts.onPut(url, body);
    }
    if (method === "PATCH" && opts?.onPatch) {
      return opts.onPatch(url, body);
    }
    return respostaJson({ dados: [] });
  });
}

describe("Negócios: atualização bimestral e quadro de placas", () => {
  beforeAll(async () => {
    await import("./NegociosPage.js");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("exibe 4 colunas, contadores, barra de progresso e trata conflito 409 recarregando o quadro com aviso", async () => {
    let quadrosBuscados = 0;
    vi.stubGlobal(
      "fetch",
      stubFetchNegocios({
        onGet: async (url) => {
          if (url.endsWith("/negocios/atualizacao/quadro")) {
            quadrosBuscados += 1;
            return respostaJson(quadroMockBase);
          }
          return null;
        },
        onPost: async () =>
          respostaJson(
            {
              erro: {
                codigo: "CONFLITO_VERSAO",
                mensagem: "Cartão foi alterado por outro usuário; recarregue o quadro",
              },
            },
            409,
          ),
      }),
    );

    render(
      <MemoryRouter initialEntries={["/negocios"]}>
        <RotasApp sessaoInicial={sessaoNegocios()} />
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole("heading", { name: "Negócios" }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(await screen.findByText(/1 de 3 atualizados \(33,33%\)/i)).toBeInTheDocument();
    expect(screen.getByText("Carlos Silva")).toBeInTheDocument();
    expect(screen.getByText("Ana Souza")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /Coluna Inválido \(0\)/i })).toBeInTheDocument();

    const cargasAntes = quadrosBuscados;
    fireEvent.change(screen.getByLabelText(/Mover cartão Carlos Silva/i), {
      target: { value: "contatado" },
    });

    expect(
      (await screen.findAllByText(/Cartão foi alterado por outro usuário; recarregue o quadro/i))
        .length,
    ).toBeGreaterThan(0);
    await waitFor(() => {
      expect(quadrosBuscados).toBeGreaterThan(cargasAntes);
    });
  });

  it("exige confirmação exibindo o que será afetado antes de mover para Retirado", async () => {
    const postCalls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal(
      "fetch",
      stubFetchNegocios({
        onPost: async (u, body) => {
          postCalls.push({ url: u, body });
          return respostaJson({ id: 101, coluna: "retirado", versao: 3, imoveis_inativados: 2 });
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={["/negocios"]}>
        <RotasApp sessaoInicial={sessaoNegocios()} />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Carlos Silva", {}, { timeout: 5000 })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Mover cartão Carlos Silva/i), {
      target: { value: "retirado" },
    });

    const dialog = await screen.findByRole("dialog", { name: /Confirmar retirada/i });
    expect(within(dialog).getByText(/2 imóvel\(is\) ativo\(s\)/i)).toBeInTheDocument();
    expect(postCalls).toHaveLength(0);

    fireEvent.click(within(dialog).getByRole("button", { name: /Confirmar retirada/i }));
    await waitFor(() => {
      expect(postCalls).toContainEqual({
        url: "/api/v1/negocios/atualizacao/cartoes/101/mover",
        body: { coluna: "retirado", versao: 2, confirmado: true },
      });
    });
  });

  it("abre página/painel do proprietário com reativação individual, modelo editável e WhatsApp manual", async () => {
    const postCalls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal(
      "fetch",
      stubFetchNegocios({
        onPost: async (u, body) => {
          postCalls.push({ url: u, body });
          if (u.endsWith("/reativar-imoveis")) {
            return respostaJson({ id: 88, codigo: "IM00088", ativo: true });
          }
          if (u.endsWith("/whatsapp/registro")) {
            return respostaJson({
              contato: {
                id: 1,
                cartao_id: 101,
                canal: "whatsapp",
                criado_em: "2026-11-19T12:00:00Z",
              },
              sugestao_mover: {
                cartao_id: 101,
                coluna_sugerida: "contatado",
                versao_atual: 2,
              },
            });
          }
          return respostaJson({ ok: true });
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={["/negocios"]}>
        <RotasApp sessaoInicial={sessaoNegocios()} />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Carlos Silva", {}, { timeout: 5000 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Proprietário Carlos Silva/i }));

    const drawer = await screen.findByRole("dialog");
    expect(within(drawer).getByText(/IM00088/i)).toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole("button", { name: /Reativar imóvel IM00088/i }));

    await waitFor(() => {
      expect(postCalls).toContainEqual({
        url: "/api/v1/negocios/atualizacao/proprietarios/41/reativar-imoveis",
        body: { imovel_id: 88 },
      });
    });

    fireEvent.click(within(drawer).getByRole("button", { name: /Gerar link WhatsApp/i }));
    const linkWa = await within(drawer).findByRole("link", { name: /Abrir WhatsApp/i });
    expect(linkWa).toHaveAttribute("href", expect.stringContaining("https://wa.me/5521999990001"));

    fireEvent.click(within(drawer).getByRole("button", { name: /Registrar contato realizado/i }));
    expect(
      await within(drawer).findByRole("button", { name: /Mover para Contatado/i }),
    ).toBeInTheDocument();
  });

  it("alterna para a aba Quadro de placas reutilizando o painel de placas", async () => {
    vi.stubGlobal("fetch", stubFetchNegocios());

    render(
      <MemoryRouter initialEntries={["/negocios"]}>
        <RotasApp sessaoInicial={sessaoNegocios()} />
      </MemoryRouter>,
    );

    fireEvent.click(
      await screen.findByRole("tab", { name: /Quadro de placas/i }, { timeout: 5000 }),
    );
    expect(
      await screen.findByRole("region", { name: /Quadro de 5 colunas de placas/i }),
    ).toBeInTheDocument();
  });
});
