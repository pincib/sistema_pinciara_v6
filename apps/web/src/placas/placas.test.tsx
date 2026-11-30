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

function sessaoGestor(): RespostaSessao {
  return {
    usuario: {
      id: 1,
      nome: "Maria Gestora",
      email: "gestor@pinciara.local",
      perfil: "gestor",
      trocar_senha: false,
    },
    modulos: ["nucleo", "cadastros", "placas", "negocios", "avisos", "ajuda"],
    permissoes: {},
    csrf: "csrf-placas",
  };
}

describe("Placas: quadro de estoque, mínimos e histórico", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("exibe quadro de 5 colunas, cria faltantes, cria placa em cm, move para utilizada e recarrega em 409", async () => {
    let quadroAtual = {
      colunas: {
        minimo: [
          {
            material: "lona",
            altura_cm: 100,
            comprimento_cm: 200,
            pretensao: "compre",
            quantidade_minima: 3,
            quantidade_estoque: 1,
            quantidade_a_fazer: 0,
            quantidade_disponivel: 1,
            falta: 2,
            atualizado_em: "2026-11-18T10:00:00.000Z",
          },
        ],
        estoque: [
          {
            id: 1,
            codigo: "PC00001",
            altura_cm: 100,
            comprimento_cm: 200,
            material: "lona",
            pretensao: "compre",
            estado: "estoque",
            imovel_id: null,
            observacoes: null,
            versao: 1,
          },
        ],
        a_fazer: [],
        utilizadas: [],
        manutencao: [],
      },
      faltas: [
        {
          material: "lona",
          altura_cm: 100,
          comprimento_cm: 200,
          quantidade_minima: 3,
          falta: 2,
        },
      ],
      contadores: {
        minimo: 1,
        faltas: 2,
        estoque: 1,
        a_fazer: 0,
        utilizadas: 0,
        manutencao: 0,
      },
    };

    const chamadas: Array<{ metodo: string; url: string; body: unknown }> = [];
    let erroConflitoPendente = true;

    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      const u = String(url);
      const metodo = init?.method ?? "GET";
      if (metodo !== "GET") {
        chamadas.push({
          metodo,
          url: u,
          body: init?.body ? JSON.parse(String(init.body)) : undefined,
        });
      }
      if (u.includes("/avisos/contador")) {
        return respostaJson({ nao_lidos: 0 });
      }
      if (u.includes("/imoveis")) {
        return respostaJson({
          dados: [
            {
              id: 55,
              codigo: "AP00055",
              logradouro: "Rua Tupis",
              numero: "10",
            },
          ],
          total: 1,
        });
      }
      if (u.includes("/negocios/placas/quadro")) {
        return respostaJson(quadroAtual);
      }
      if (u.endsWith("/placas/minimos/criar-faltantes")) {
        return respostaJson({ criadas: [{ id: 2, codigo: "PC00002" }], total: 1 });
      }
      if (u.endsWith("/placas/minimos")) {
        return respostaJson({ dados: quadroAtual.colunas.minimo, total: 1 });
      }
      if (u.endsWith("/placas") && metodo === "POST") {
        return respostaJson({ id: 3, codigo: "PC00003", estado: "estoque" }, 201);
      }
      if (/\/placas\/\d+$/.test(u) && metodo === "DELETE") {
        return {
          ok: true,
          status: 204,
          headers: new Headers(),
          text: async () => "",
        };
      }
      if (u.endsWith("/placas") && metodo === "GET") {
        return respostaJson({
          dados: [...quadroAtual.colunas.estoque, ...quadroAtual.colunas.utilizadas],
          total: quadroAtual.colunas.estoque.length + quadroAtual.colunas.utilizadas.length,
        });
      }
      if (u.includes("/placas?") && metodo === "GET") {
        return respostaJson({ dados: quadroAtual.colunas.estoque, total: 1 });
      }
      if (u.endsWith("/placas/1/mover")) {
        if (erroConflitoPendente) {
          erroConflitoPendente = false;
          quadroAtual = {
            ...quadroAtual,
            colunas: {
              ...quadroAtual.colunas,
              estoque: quadroAtual.colunas.estoque.map((p) => ({ ...p, versao: 2 })),
            },
          };
          return respostaJson(
            {
              erro: {
                codigo: "CONFLITO_VERSAO",
                mensagem: "Placa alterada por outro usuário; recarregue antes de mover",
              },
            },
            409,
          );
        }
        return respostaJson({ id: 1, codigo: "PC00001", estado: "utilizada", versao: 3 });
      }
      if (u.endsWith("/placas/1/movimentos")) {
        return respostaJson({
          dados: [
            {
              id: "10",
              placa_id: 1,
              usuario_id: 1,
              de_estado: null,
              para_estado: "estoque",
              de_imovel_id: null,
              para_imovel_id: null,
              observacao: "Cadastro inicial",
              criado_em: "2026-11-18T09:00:00.000Z",
            },
          ],
          total: 1,
        });
      }
      return respostaJson({ dados: [], total: 0 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <MemoryRouter initialEntries={["/cadastros/placas"]}>
        <RotasApp sessaoInicial={sessaoGestor()} />
      </MemoryRouter>,
    );

    // 5 colunas do quadro
    expect(await screen.findByLabelText(/Coluna Mínimo/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Coluna Estoque/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Coluna A fazer/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Coluna Utilizadas/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Coluna Manutenção/i)).toBeInTheDocument();
    expect(screen.getByText("PC00001")).toBeInTheDocument();

    // Criar faltantes
    fireEvent.click(screen.getByRole("button", { name: /Criar faltantes/i }));
    await waitFor(() => {
      expect(chamadas.some((c) => c.url.includes("/placas/minimos/criar-faltantes"))).toBe(true);
    });

    // Criar nova placa em cm
    fireEvent.click(screen.getByRole("button", { name: /Nova placa/i }));
    const drawerNova = screen.getByRole("dialog", { name: /Nova placa/i });
    fireEvent.change(within(drawerNova).getByLabelText(/Altura \(cm\)/i), {
      target: { value: "80" },
    });
    fireEvent.change(within(drawerNova).getByLabelText(/Comprimento \(cm\)/i), {
      target: { value: "120" },
    });
    fireEvent.click(within(drawerNova).getByRole("button", { name: /Salvar placa/i }));
    await waitFor(() => {
      expect(chamadas.some((c) => c.metodo === "POST" && c.url.endsWith("/placas"))).toBe(true);
    });

    // Mover para manutenção e testar recarga automática após conflito 409
    const selectMover = screen.getByLabelText(/Mover cartão PC00001/i);
    fireEvent.change(selectMover, { target: { value: "manutencao" } });
    expect((await screen.findAllByText(/alterada por outro usuário/i)).length).toBeGreaterThan(0);
    expect(await screen.findByText("v2")).toBeInTheDocument();

    // Abrir histórico da placa
    fireEvent.click(screen.getByRole("button", { name: /Histórico PC00001/i }));
    expect(await screen.findByText(/Cadastro inicial/i)).toBeInTheDocument();
  });

  it("permite adicionar placa direto em qualquer coluna e excluir placa pelo quadro", async () => {
    const quadroAtual = {
      colunas: {
        minimo: [],
        estoque: [
          {
            id: 10,
            codigo: "PC00010",
            altura_cm: 100,
            comprimento_cm: 200,
            material: "lona",
            pretensao: "compre",
            estado: "estoque",
            imovel_id: null,
            observacoes: null,
            versao: 1,
          },
        ],
        a_fazer: [],
        utilizadas: [
          {
            id: 11,
            codigo: "PC00011",
            altura_cm: 60,
            comprimento_cm: 90,
            material: "adesivo",
            pretensao: "alugue",
            estado: "utilizada",
            imovel_id: 55,
            observacoes: null,
            versao: 1,
          },
        ],
        manutencao: [],
      },
      faltas: [],
      contadores: {
        minimo: 0,
        faltas: 0,
        estoque: 1,
        a_fazer: 0,
        utilizadas: 1,
        manutencao: 0,
      },
    };

    const chamadas: Array<{ metodo: string; url: string; body: unknown }> = [];
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      const u = String(url);
      const metodo = init?.method ?? "GET";
      if (metodo !== "GET") {
        chamadas.push({
          metodo,
          url: u,
          body: init?.body ? JSON.parse(String(init.body)) : undefined,
        });
      }
      if (u.includes("/avisos/contador")) {
        return respostaJson({ nao_lidos: 0 });
      }
      if (u.includes("/imoveis")) {
        return respostaJson({
          dados: [{ id: 55, codigo: "AP00055", logradouro: "Rua Tupis", numero: "10" }],
          total: 1,
        });
      }
      if (u.includes("/negocios/placas/quadro")) {
        return respostaJson(quadroAtual);
      }
      if (u.endsWith("/placas/minimos")) {
        return respostaJson({ dados: [], total: 0 });
      }
      if (u.endsWith("/placas") && metodo === "POST") {
        return respostaJson({ id: 12, codigo: "PC00012", estado: "utilizada", imovel_id: 55 }, 201);
      }
      if (/\/placas\/\d+$/.test(u) && metodo === "DELETE") {
        return {
          ok: true,
          status: 204,
          headers: new Headers(),
          text: async () => "",
        };
      }
      if (u.endsWith("/placas") && metodo === "GET") {
        return respostaJson({
          dados: [...quadroAtual.colunas.estoque, ...quadroAtual.colunas.utilizadas],
          total: 2,
        });
      }
      return respostaJson({ dados: [], total: 0 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <MemoryRouter initialEntries={["/cadastros/placas"]}>
        <RotasApp sessaoInicial={sessaoGestor()} />
      </MemoryRouter>,
    );

    expect(await screen.findByText("PC00011")).toBeInTheDocument();

    // Adicionar placa diretamente na coluna Utilizadas (com imóvel vinculado)
    fireEvent.click(screen.getByRole("button", { name: /Adicionar placa em Utilizadas/i }));
    const drawerNova = screen.getByRole("dialog", { name: /Nova placa/i });
    expect(within(drawerNova).getByLabelText(/Imóvel vinculado/i)).toBeInTheDocument();
    fireEvent.click(within(drawerNova).getByRole("button", { name: /Salvar placa/i }));
    await waitFor(() => {
      const postCriar = chamadas.find((c) => c.metodo === "POST" && c.url.endsWith("/placas"));
      expect(postCriar?.body).toMatchObject({ estado_inicial: "utilizada", imovel_id: 55 });
    });

    // Excluir placa utilizada diretamente pelo card do quadro
    const botaoExcluir = await screen.findByRole("button", { name: /Excluir PC00011/i });
    fireEvent.click(botaoExcluir);
    const dialogExcluir = await screen.findByRole("dialog", {
      name: /Mover placa para lixeira/i,
    });
    expect(within(dialogExcluir).getByText(/desvinculada do imóvel #55/i)).toBeInTheDocument();
    fireEvent.click(within(dialogExcluir).getByRole("button", { name: /Confirmar/i }));
    await waitFor(() => {
      expect(chamadas.some((c) => c.metodo === "DELETE" && c.url.endsWith("/placas/11"))).toBe(
        true,
      );
    });
  });
});
