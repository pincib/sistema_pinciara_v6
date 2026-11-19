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

function sessaoAdmin(): RespostaSessao {
  return {
    usuario: {
      id: 1,
      nome: "Maria Gestora",
      email: "gestor@pinciara.local",
      perfil: "gestor",
      trocar_senha: false,
    },
    modulos: ["nucleo", "cadastros", "contratos", "operacoes", "avisos", "ajuda"],
    permissoes: {},
    csrf: "csrf-op",
  };
}

function mockOperacoes(handlers?: {
  onPost?: (url: string, body: unknown) => Response | Promise<unknown>;
  onPatch?: (url: string, body: unknown) => Response | Promise<unknown>;
}) {
  const hoje = new Date();
  const em4Dias = new Date(hoje.getTime() + 4 * 86_400_000).toISOString().slice(0, 10);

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
    if (u.includes("/imoveis")) {
      return respostaJson({
        dados: [{ id: 10, codigo: "AP00010", logradouro: "Rua A", numero: "100" }],
        total: 1,
      });
    }
    if (u.includes("/contratos")) {
      return respostaJson({
        dados: [{ id: 5, codigo: "CT00005", imovel_id: 10, imovel_codigo: "AP00010" }],
        total: 1,
      });
    }
    if (u.includes("/pessoas")) {
      return respostaJson({
        dados: [{ id: 30, codigo: "FO00030", nome: "Elétrica Sol" }],
        total: 1,
      });
    }
    if (u.endsWith("/manutencoes/1")) {
      return respostaJson({
        id: 1,
        codigo: "MN00001",
        imovel_id: 10,
        imovel_codigo: "AP00010",
        contrato_id: 5,
        categoria: "hidraulica",
        descricao: "Vazamento pia",
        prioridade: "alta",
        responsavel_custo: "proprietario",
        estado: "aguardando_aprovacao",
        teto_aplicado_centavos: "50000",
        prestador_id: null,
        prestador_nome: null,
        despesa_id: null,
        cobranca_id: null,
        recorrente: true,
        observacoes: null,
        orcamentos: [
          {
            id: 7,
            manutencao_id: 1,
            fornecedor_pessoa_id: 30,
            fornecedor_nome: "Elétrica Sol",
            valor_centavos: "85000",
            descricao: "Troca encanamento",
            aprovado: false,
            aprovado_por: null,
            justificativa: null,
            aprovado_em: null,
            criado_em: "2026-11-19T10:00:00.000Z",
          },
        ],
        versao: 1,
        criado_por: 1,
        criado_em: "2026-11-19T10:00:00.000Z",
        atualizado_em: "2026-11-19T10:00:00.000Z",
        deletado_em: null,
      });
    }
    if (u.includes("/manutencoes")) {
      return respostaJson({
        dados: [
          {
            id: 1,
            codigo: "MN00001",
            imovel_id: 10,
            imovel_codigo: "AP00010",
            contrato_id: 5,
            categoria: "hidraulica",
            descricao: "Vazamento pia",
            prioridade: "alta",
            responsavel_custo: "proprietario",
            estado: "aguardando_aprovacao",
            teto_aplicado_centavos: "50000",
            prestador_id: null,
            prestador_nome: null,
            despesa_id: null,
            cobranca_id: null,
            recorrente: true,
            observacoes: null,
            orcamentos: [],
            versao: 1,
            criado_por: 1,
            criado_em: "2026-11-19T10:00:00.000Z",
            atualizado_em: "2026-11-19T10:00:00.000Z",
            deletado_em: null,
          },
        ],
        total: 1,
      });
    }
    if (u.includes("/vistorias/comparar")) {
      return respostaJson({
        entrada_id: 1,
        saida_id: 2,
        imovel_id: 10,
        degradacoes: [
          {
            comodo: "Sala",
            item: "Pintura",
            estado_entrada: "excelente",
            estado_saida: "ruim",
            observacao_saida: "Manchas",
          },
        ],
        faltantes: [],
        sem_alteracao: [],
        novos: [],
      });
    }
    if (u.endsWith("/vistorias/2")) {
      return respostaJson({
        id: 2,
        codigo: "VS00002",
        imovel_id: 10,
        imovel_codigo: "AP00010",
        contrato_id: 5,
        tipo: "saida",
        data: "2026-11-19",
        laudo_emitido_em: "2026-11-19T10:00:00.000Z",
        prazo_contestacao_ate: em4Dias,
        estado: "emitida",
        contestacao_texto: null,
        contestada_em: null,
        observacoes: null,
        itens: [],
        versao: 1,
        criado_por: 1,
        criado_em: "2026-11-19T10:00:00.000Z",
        atualizado_em: "2026-11-19T10:00:00.000Z",
        deletado_em: null,
      });
    }
    if (u.includes("/vistorias")) {
      return respostaJson({
        dados: [
          {
            id: 1,
            codigo: "VS00001",
            imovel_id: 10,
            imovel_codigo: "AP00010",
            contrato_id: 5,
            tipo: "entrada",
            data: "2025-11-01",
            laudo_emitido_em: "2025-11-01T10:00:00.000Z",
            prazo_contestacao_ate: "2025-11-06",
            estado: "encerrada",
            contestacao_texto: null,
            contestada_em: null,
            observacoes: null,
            itens: [],
            versao: 1,
            criado_por: 1,
            criado_em: "2025-11-01T10:00:00.000Z",
            atualizado_em: "2025-11-01T10:00:00.000Z",
            deletado_em: null,
          },
          {
            id: 2,
            codigo: "VS00002",
            imovel_id: 10,
            imovel_codigo: "AP00010",
            contrato_id: 5,
            tipo: "saida",
            data: "2026-11-19",
            laudo_emitido_em: "2026-11-19T10:00:00.000Z",
            prazo_contestacao_ate: em4Dias,
            estado: "emitida",
            contestacao_texto: null,
            contestada_em: null,
            observacoes: null,
            itens: [],
            versao: 1,
            criado_por: 1,
            criado_em: "2026-11-19T10:00:00.000Z",
            atualizado_em: "2026-11-19T10:00:00.000Z",
            deletado_em: null,
          },
        ],
        total: 2,
      });
    }
    if (u.includes("/seguros/a-vencer")) {
      return respostaJson({
        dados: [
          {
            id: 3,
            codigo: "SG00003",
            imovel_codigo: "AP00010",
            seguradora: "Porto Seguro",
            apolice: "AP-99",
            vigencia_fim: em4Dias,
            estado: "a_vencer",
          },
        ],
      });
    }
    if (u.includes("/seguros")) {
      return respostaJson({
        dados: [
          {
            id: 3,
            codigo: "SG00003",
            imovel_id: 10,
            imovel_codigo: "AP00010",
            contrato_id: 5,
            seguradora: "Porto Seguro",
            apolice: "AP-99",
            vigencia_inicio: "2025-12-01",
            vigencia_fim: em4Dias,
            cobertura_centavos: "30000000",
            premio_centavos: "120000",
            estado: "a_vencer",
            alerta_enviado_em: null,
            motivo_cancelamento: null,
            observacoes: null,
            versao: 1,
            criado_por: 1,
            criado_em: "2025-12-01T10:00:00.000Z",
            atualizado_em: "2025-12-01T10:00:00.000Z",
            deletado_em: null,
          },
        ],
        total: 1,
      });
    }
    if (u.includes("/tributos")) {
      return respostaJson({
        dados: [
          {
            id: 11,
            imovel_id: 10,
            imovel_codigo: "AP00010",
            tipo: "iptu",
            exercicio: 2026,
            numero_cota: 1,
            competencia: "2026-01",
            valor_centavos: "33334",
            vencimento: "2026-01-10",
            pago_em: null,
            comprovante_anexo_id: null,
            observacoes: null,
            criado_por: 1,
            criado_em: "2026-01-01T10:00:00.000Z",
            atualizado_em: "2026-01-01T10:00:00.000Z",
          },
        ],
        total: 1,
      });
    }
    if (u.includes("/trocas-titularidade")) {
      return respostaJson({
        dados: [
          {
            id: 12,
            imovel_id: 10,
            imovel_codigo: "AP00010",
            contrato_id: 5,
            concessionaria: "luz",
            protocolo: "ENEL-100",
            estado: "em_andamento",
            justificativa: null,
            observacoes: null,
            criado_por: 1,
            criado_em: "2026-11-01T10:00:00.000Z",
            atualizado_em: "2026-11-01T10:00:00.000Z",
          },
        ],
        total: 1,
      });
    }
    return respostaJson({ dados: [], total: 0 });
  });
}

describe("10.10 — Operações (manutenção c/ bloqueio teto, vistoria c/ contagem contestação, seguros, tributos CSV, trocas)", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("mostra bloqueio acima do teto em manutenção e permite aprovação com justificativa", async () => {
    const postCalls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal(
      "fetch",
      mockOperacoes({
        onPost: async (u, body) => {
          postCalls.push({ url: u, body });
          return respostaJson({
            id: 1,
            codigo: "MN00001",
            imovel_id: 10,
            imovel_codigo: "AP00010",
            estado: "aprovada",
            teto_aplicado_centavos: "50000",
            orcamentos: [],
          });
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={["/operacoes"]}>
        <RotasApp sessaoInicial={sessaoAdmin()} />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: "Operações" })).toBeInTheDocument();
    expect(await screen.findByText("MN00001")).toBeInTheDocument();
    expect(screen.getByText(/Recorrente/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Gerenciar" }));
    const drawer = await screen.findByRole("dialog");
    expect(await within(drawer).findByText(/acima do teto/i)).toBeInTheDocument();

    fireEvent.change(within(drawer).getByLabelText(/Justificativa do proprietário/i), {
      target: { value: "Proprietário aprovou por telefone" },
    });
    fireEvent.click(within(drawer).getByRole("button", { name: "Aprovar orçamento" }));

    await waitFor(() => {
      expect(postCalls.some((c) => c.url.endsWith("/manutencoes/1/aprovacao"))).toBe(true);
    });
  });

  it("exibe contagem regressiva de contestação e comparação entrada vs saída em Vistorias", async () => {
    vi.stubGlobal("fetch", mockOperacoes());

    render(
      <MemoryRouter initialEntries={["/operacoes"]}>
        <RotasApp sessaoInicial={sessaoAdmin()} />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("tab", { name: /Vistorias/i }));
    expect(
      (await screen.findAllByText(/restante\(s\) para contestar/i)).length,
    ).toBeGreaterThanOrEqual(1);

    fireEvent.change(screen.getByLabelText(/Vistoria de entrada/i), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText(/Vistoria de saída/i), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Comparar vistorias" }));

    expect(await screen.findByText(/Pintura/i)).toBeInTheDocument();
    expect(screen.getByText(/Manchas/i)).toBeInTheDocument();
  });

  it("exibe seguros a vencer D-30, tributos parcelados com CSV e alteração de troca", async () => {
    const patchCalls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal(
      "fetch",
      mockOperacoes({
        onPatch: async (u, body) => {
          patchCalls.push({ url: u, body });
          return respostaJson({ id: 12, estado: "indeferida" });
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={["/operacoes"]}>
        <RotasApp sessaoInicial={sessaoAdmin()} />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("tab", { name: /Seguros/i }));
    expect(await screen.findByText(/Apólices a vencer em 30 dias/i)).toBeInTheDocument();
    expect((await screen.findAllByText(/Porto Seguro/i)).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("tab", { name: /Tributos/i }));
    expect(await screen.findByText("R$ 333,34")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Exportar relatório CSV/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Trocas/i }));
    expect(await screen.findByText("ENEL-100")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Atualizar estado" }));
    const drawer = await screen.findByRole("dialog");
    fireEvent.change(within(drawer).getByLabelText(/Novo estado/i), {
      target: { value: "indeferida" },
    });
    fireEvent.change(within(drawer).getByLabelText(/Justificativa/i), {
      target: { value: "Fatura em aberto do antigo ocupante" },
    });
    fireEvent.click(within(drawer).getByRole("button", { name: "Salvar estado" }));

    await waitFor(() => {
      expect(patchCalls.some((c) => c.url.endsWith("/trocas-titularidade/12/status"))).toBe(true);
    });
  });
});
