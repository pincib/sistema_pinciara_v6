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

function sessaoPerfil(perfil: "gestor" | "financeiro"): RespostaSessao {
  return {
    usuario: {
      id: perfil === "gestor" ? 1 : 2,
      nome: perfil === "gestor" ? "Maria Gestora" : "Paulo Financeiro",
      email: `${perfil}@pinciara.local`,
      perfil,
      trocar_senha: false,
    },
    modulos: ["nucleo", "cadastros", "contratos", "financeiro", "avisos", "ajuda"],
    permissoes: {
      financeiro: perfil === "gestor" ? ["ler", "escrever", "gerenciar"] : ["ler", "escrever"],
    },
    csrf: "csrf-fin",
  };
}

function mockFinanceiroBase(handlers?: {
  onPost?: (url: string, body: unknown) => Response | Promise<unknown>;
  onPut?: (url: string, body: unknown) => Response | Promise<unknown>;
}) {
  return vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
    const u = String(url);
    const metodo = init?.method ?? "GET";
    const corpo = init?.body ? JSON.parse(String(init.body)) : {};

    if (metodo === "POST" && handlers?.onPost) {
      const custom = await handlers.onPost(u, corpo);
      if (custom) {
        return custom;
      }
    }
    if (metodo === "PUT" && handlers?.onPut) {
      const custom = await handlers.onPut(u, corpo);
      if (custom) {
        return custom;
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
    if (u.includes("/financeiro/encargos/simulacao")) {
      return respostaJson({
        cobranca_id: 101,
        status: "atrasada",
        vencimento_efetivo: "2026-11-05",
        data_pagamento: "2026-11-15",
        dias_atraso: 10,
        valor_nominal_centavos: "100000",
        multa_centavos: "2000",
        juros_centavos: "333",
        total_devido_centavos: "102333",
      });
    }
    if (u.includes("/financeiro/cobrancas")) {
      return respostaJson({
        dados: [
          {
            id: 101,
            contrato_id: 5,
            contrato_codigo: "CT00005",
            imovel_id: 10,
            imovel_codigo: "AP00010",
            competencia: "2026-11",
            vencimento_base: "2026-11-05",
            vencimento_efetivo: "2026-11-05",
            valor_nominal_centavos: "100000",
            pro_rata: false,
            dias_vigencia: 30,
            dias_mes: 30,
            status: "atrasada",
            observacoes: null,
            versao: 1,
            criado_em: "2026-11-01T10:00:00.000Z",
            atualizado_em: "2026-11-01T10:00:00.000Z",
            itens: [
              {
                id: 1,
                cobranca_id: 101,
                tipo: "aluguel",
                descricao: "Aluguel mensal",
                valor_centavos: "100000",
                repassavel: true,
                recobrado_de_despesa_id: null,
                criado_em: "2026-11-01T10:00:00.000Z",
              },
            ],
            baixas: [],
          },
        ],
        pagina: 1,
        limite: 50,
        total: 1,
      });
    }
    if (u.includes("/financeiro/repasses")) {
      return respostaJson({
        dados: [
          {
            id: 201,
            cobranca_id: 101,
            baixa_id: 301,
            proprietario_pessoa_id: 1,
            proprietario_nome: "Carlos Proprietário",
            proprietario_tipo_pessoa: "PF",
            competencia: "2026-11",
            contrato_codigo: "CT00005",
            cota_pb: 10000,
            base_centavos: "100000",
            taxa_administracao_centavos: "10000",
            irrf_centavos: "0",
            valor_liquido_centavos: "90000",
            status: "previsto",
            previsto_para: "2026-11-23",
            autorizado_em: null,
            autorizado_por: null,
            transferido_em: null,
            transferido_por: null,
            observacoes: null,
            versao: 1,
            criado_em: "2026-11-16T10:00:00.000Z",
            atualizado_em: "2026-11-16T10:00:00.000Z",
          },
        ],
        pagina: 1,
        limite: 50,
        total: 1,
      });
    }
    if (u.includes("/financeiro/despesas")) {
      return respostaJson({
        dados: [],
        pagina: 1,
        limite: 50,
        total: 0,
      });
    }
    if (u.includes("/financeiro/inadimplencia")) {
      return respostaJson({
        data_referencia: "2026-11-19",
        total_inadimplentes: 1,
        valor_total_nominal_centavos: "100000",
        valor_total_atualizado_centavos: "102467",
        faixas: [
          {
            faixa: "1-5",
            quantidade: 0,
            valor_nominal_centavos: "0",
            total_com_encargos_centavos: "0",
          },
          {
            faixa: "6-15",
            quantidade: 1,
            valor_nominal_centavos: "100000",
            total_com_encargos_centavos: "102467",
          },
          {
            faixa: "16-30",
            quantidade: 0,
            valor_nominal_centavos: "0",
            total_com_encargos_centavos: "0",
          },
          {
            faixa: "31-60",
            quantidade: 0,
            valor_nominal_centavos: "0",
            total_com_encargos_centavos: "0",
          },
          {
            faixa: "61-120",
            quantidade: 0,
            valor_nominal_centavos: "0",
            total_com_encargos_centavos: "0",
          },
          {
            faixa: "121+",
            quantidade: 0,
            valor_nominal_centavos: "0",
            total_com_encargos_centavos: "0",
          },
        ],
        itens: [
          {
            cobranca_id: 101,
            contrato_id: 5,
            contrato_codigo: "CT00005",
            imovel_id: 10,
            imovel_codigo: "AP00010",
            competencia: "2026-11",
            vencimento_efetivo: "2026-11-05",
            dias_atraso: 14,
            faixa: "6-15",
            valor_nominal_centavos: "100000",
            multa_centavos: "2000",
            juros_centavos: "467",
            total_atualizado_centavos: "102467",
          },
        ],
      });
    }
    if (u.includes("/financeiro/regua")) {
      return respostaJson({
        dados: [
          {
            id: 1,
            cobranca_id: 101,
            competencia: "2026-11",
            vencimento_efetivo: "2026-11-05",
            etapa: "D+10",
            status: "simulado",
            enviado_realmente: false,
            texto: "[SIMULADO D+10] Cobrança em atraso: contrato CT00005.",
            gerado_em: "2026-11-16T10:00:00.000Z",
          },
        ],
        pagina: 1,
        limite: 50,
        total: 1,
      });
    }
    if (u.includes("/financeiro/razao/verificacao")) {
      return respostaJson({
        integra: true,
        total: 3,
        saldo_final_centavos: "90000",
      });
    }
    if (u.includes("/financeiro/razao")) {
      return respostaJson({
        dados: [
          {
            id: "1",
            seq: "1",
            data: "2026-11-15",
            competencia: "2026-11",
            tipo: "credito",
            categoria: "recebimento_cobranca",
            valor_centavos: "102333",
            saldo_acumulado_centavos: "102333",
            referencia_tipo: "baixa",
            referencia_id: "301",
            descricao: "Baixa CT00005",
            criado_em: "2026-11-15T12:00:00.000Z",
            hash_anterior: "0".repeat(64),
            hash: "a1b2c3d4".repeat(8),
          },
        ],
        pagina: 1,
        limite: 50,
        total: 1,
        saldo_atual_centavos: "102333",
      });
    }
    if (u.includes("/financeiro/fechamentos/") && u.endsWith("/simulacao")) {
      return respostaJson({
        competencia: "2026-11",
        status_fechamento: "aberto",
        pode_fechar: false,
        bloqueios: [
          {
            codigo: "COBRANCA_PAGA_SEM_REPASSE",
            mensagem: "Existem 1 cobrança(s) paga(s) sem repasse gerado",
            quantidade: 1,
          },
        ],
        avisos: [
          {
            codigo: "COBRANCAS_EM_ABERTO",
            mensagem: "1 cobrança(s) ainda aberta(s)/atrasada(s) na competência",
            quantidade: 1,
          },
        ],
        resumo: {
          total_cobrancas: 2,
          cobrancas_pagas: 1,
          cobrancas_abertas: 1,
          repasses_total: 1,
          repasses_transferidos: 0,
          despesas_abertas: 0,
          lancamentos_razao: 3,
        },
      });
    }
    if (u.includes("/financeiro/fechamentos")) {
      return respostaJson({
        dados: [
          {
            competencia: "2026-10",
            status: "fechado",
            fechado_por: 1,
            fechado_em: "2026-11-01T18:00:00.000Z",
            reaberto_por: null,
            reaberto_em: null,
            motivo_reabertura: null,
            simulacao: null,
          },
        ],
      });
    }
    if (u.includes("/financeiro/grade")) {
      return respostaJson({
        ano: 2026,
        linhas: [
          {
            contrato_id: 5,
            contrato_codigo: "CT00005",
            imovel_id: 10,
            imovel_codigo: "AP00010",
            status_contrato: "ativo",
            inquilino_principal: "Lucas Inquilino",
            meses: Array.from({ length: 12 }, (_, idx) => {
              const comp = `2026-${String(idx + 1).padStart(2, "0")}`;
              if (idx === 10) {
                return {
                  competencia: comp,
                  status: "atrasado",
                  cobranca_id: 101,
                  valor_nominal_centavos: "100000",
                  vencimento_efetivo: "2026-11-05",
                  marca_manual: null,
                  vigente_no_mes: true,
                };
              }
              return {
                competencia: comp,
                status: "sem_cobranca",
                cobranca_id: null,
                valor_nominal_centavos: null,
                vencimento_efetivo: null,
                marca_manual: null,
                vigente_no_mes: true,
              };
            }),
          },
        ],
      });
    }
    if (u.includes("/financeiro/irrf-faixas")) {
      return respostaJson({
        aviso_validacao:
          "Tabela vigência 2024-02-01 importada da v5 — a validar com o contador (P2)",
        vigencias: ["2024-02-01"],
        dados: [
          {
            vigencia_inicio: "2024-02-01",
            faixa: 1,
            limite_inferior_centavos: "0",
            limite_superior_centavos: "225920",
            aliquota_pb: 0,
            deducao_centavos: "0",
          },
        ],
      });
    }
    if (u.includes("/financeiro/feriados")) {
      return respostaJson({
        ano: 2026,
        dados: [{ data: "2026-11-02", descricao: "Finados", tipo: "nacional" }],
        total: 1,
      });
    }
    return respostaJson({ dados: [], total: 0 });
  });
}

describe("10.7 — Financeiro (baixa c/ encargos backend, régua simulada, razão/fechamento, grade, guia)", () => {
  afterEach(() => {
    localStorage.clear();
    cleanup();
    vi.restoreAllMocks();
  });

  it("exibe guia Como funciona recolhível e baixa calculando multa/juros exatamente do backend", async () => {
    const mutacoes: Array<{ url: string; body: unknown }> = [];
    const fetchMock = mockFinanceiroBase({
      onPost: async (u, body) => {
        mutacoes.push({ url: u, body });
        return respostaJson(
          { cobranca: { id: 101, status: "paga" }, baixa: { id: 301 }, repasses: [] },
          201,
        );
      },
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <MemoryRouter initialEntries={["/financeiro"]}>
        <RotasApp sessaoInicial={sessaoPerfil("gestor")} />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: "Financeiro" })).toBeInTheDocument();
    expect(screen.getByText(/Como funciona/i)).toBeInTheDocument();
    expect(await screen.findByText("CT00005")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Dar baixa" }));

    const drawer = await screen.findByRole("dialog");
    await waitFor(() => {
      expect(within(drawer).getByText("R$ 20,00")).toBeInTheDocument();
      expect(within(drawer).getByText("R$ 3,33")).toBeInTheDocument();
      expect(within(drawer).getByText("R$ 1.023,33")).toBeInTheDocument();
    });

    const inputValor = within(drawer).getByLabelText(/Valor pago/i);
    fireEvent.change(inputValor, { target: { value: "900,00" } });
    fireEvent.click(within(drawer).getByRole("button", { name: "Confirmar baixa" }));

    expect(
      await within(drawer).findByText(/Valor pago menor que o total devido/i),
    ).toBeInTheDocument();

    fireEvent.change(inputValor, { target: { value: "1023,33" } });
    fireEvent.click(within(drawer).getByRole("button", { name: "Confirmar baixa" }));

    await waitFor(() => {
      expect(mutacoes.some((m) => m.url.includes("/financeiro/cobrancas/101/baixas"))).toBe(true);
    });
  });

  it("renderiza inadimplência com 6 faixas e régua com status simulado sem dizer enviado", async () => {
    vi.stubGlobal("fetch", mockFinanceiroBase());

    render(
      <MemoryRouter initialEntries={["/financeiro"]}>
        <RotasApp sessaoInicial={sessaoPerfil("financeiro")} />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("tab", { name: /Inadimplência e Régua/i }));

    expect(await screen.findByText("1-5 dias")).toBeInTheDocument();
    expect(screen.getByText("6-15 dias")).toBeInTheDocument();
    expect(screen.getByText("16-30 dias")).toBeInTheDocument();
    expect(screen.getByText("31-60 dias")).toBeInTheDocument();
    expect(screen.getByText("61-120 dias")).toBeInTheDocument();
    expect(screen.getByText("121+ dias")).toBeInTheDocument();
    expect(screen.getByText("simulado")).toBeInTheDocument();
    expect(screen.queryByText(/enviado/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /IRRF e Feriados/i })).not.toBeInTheDocument();
  });

  it("exibe bloqueios na simulação de fechamento, reabertura gestor e marcação na grade mensal", async () => {
    const putCalls: Array<{ url: string; body: unknown }> = [];
    const postCalls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal(
      "fetch",
      mockFinanceiroBase({
        onPost: async (u, body) => {
          postCalls.push({ url: u, body });
          return respostaJson({ competencia: "2026-10", status: "reaberto" });
        },
        onPut: async (u, body) => {
          putCalls.push({ url: u, body });
          return respostaJson({ contrato_id: 5, competencia: "2026-01", marca: "PROP" });
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={["/financeiro"]}>
        <RotasApp sessaoInicial={sessaoPerfil("gestor")} />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("tab", { name: /Razão e Fechamento/i }));
    fireEvent.click(await screen.findByRole("button", { name: "Verificar integridade" }));
    expect(await screen.findByText(/Cadeia íntegra: 3 lançamento/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Simular fechamento" }));
    expect(
      await screen.findByText(/Existem 1 cobrança\(s\) paga\(s\) sem repasse gerado/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fechar mês" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Reabrir" }));
    const drawer = await screen.findByRole("dialog");
    fireEvent.change(within(drawer).getByLabelText(/Motivo da reabertura/i), {
      target: { value: "Ajuste contábil autorizado" },
    });
    fireEvent.click(within(drawer).getByRole("button", { name: "Confirmar reabertura" }));
    await waitFor(() => {
      expect(postCalls.some((p) => p.url.includes("/financeiro/fechamentos/2026-10/reabrir"))).toBe(
        true,
      );
    });

    fireEvent.click(screen.getByRole("tab", { name: /Grade mensal/i }));
    const seletorJan = await screen.findByLabelText(/Marca CT00005 2026-01/i);
    expect(screen.queryByLabelText(/Marca CT00005 2026-11/i)).not.toBeInTheDocument();
    fireEvent.change(seletorJan, { target: { value: "PROP" } });

    await waitFor(() => {
      expect(putCalls).toContainEqual({
        url: "/api/v1/financeiro/grade/marcas",
        body: { contrato_id: 5, competencia: "2026-01", marca: "PROP" },
      });
    });
  });

  it("alerta possível despesa duplicada ao criar despesa com aviso no backend", async () => {
    vi.stubGlobal(
      "fetch",
      mockFinanceiroBase({
        onPost: async (u) => {
          if (u.endsWith("/financeiro/despesas")) {
            return respostaJson(
              {
                id: 9,
                codigo: "DP00009",
                imovel_id: 10,
                contrato_id: null,
                categoria: "condominio",
                descricao: "Taxa extra",
                valor_centavos: "25000",
                vencimento: "2026-11-20",
                competencia: "2026-11",
                favorecido: "Condomínio Sol",
                favorecido_id: null,
                recobrar: false,
                recorrencia_id: null,
                status: "aberta",
                paga_em: null,
                motivo_cancelamento: null,
                observacoes: null,
                versao: 1,
                criado_em: "2026-11-19T10:00:00.000Z",
                atualizado_em: "2026-11-19T10:00:00.000Z",
                aviso: "possivel_duplicada",
                duplicada_de_id: 4,
              },
              201,
            );
          }
          return respostaJson({});
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={["/financeiro"]}>
        <RotasApp sessaoInicial={sessaoPerfil("financeiro")} />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("tab", { name: /^Despesas$/i }));
    fireEvent.click(await screen.findByRole("button", { name: "Nova despesa" }));
    const drawer = await screen.findByRole("dialog");

    fireEvent.change(within(drawer).getByLabelText(/Imóvel/i), { target: { value: "10" } });
    fireEvent.change(within(drawer).getByLabelText(/Descrição/i), {
      target: { value: "Taxa extra" },
    });
    fireEvent.change(within(drawer).getByLabelText(/Valor/i), { target: { value: "250,00" } });
    fireEvent.change(within(drawer).getByLabelText(/Favorecido/i), {
      target: { value: "Condomínio Sol" },
    });
    fireEvent.click(within(drawer).getByRole("button", { name: "Salvar despesa" }));

    expect((await screen.findAllByText(/possível despesa duplicada/i)).length).toBeGreaterThan(0);
  });
});
