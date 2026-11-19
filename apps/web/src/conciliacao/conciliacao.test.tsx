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
    modulos: ["nucleo", "financeiro", "conciliacao", "integracoes", "avisos", "ajuda"],
    permissoes: {
      financeiro: ["ler", "escrever"],
      conciliacao: ["ler", "escrever"],
    },
    csrf: "csrf-conc",
  };
}

describe("10.8 — Conciliação CNAB/OFX e Integrações desligadas", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("envia arquivo bancário, lista classificações e exige justificativa >= 5 chars ao resolver divergência", async () => {
    let statusItem = "divergente";
    const postCalls: Array<{ url: string; body: unknown }> = [];

    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      const u = String(url);
      const metodo = init?.method ?? "GET";
      const body = init?.body ? JSON.parse(String(init.body)) : {};

      if (metodo === "POST") {
        postCalls.push({ url: u, body });
      }
      if (u.includes("/avisos/contador")) {
        return respostaJson({ nao_lidos: 0 });
      }
      if (u.endsWith("/conciliacao/arquivos") && metodo === "GET") {
        return respostaJson({
          dados: [
            {
              id: 1,
              nome_arquivo: "retorno_nov.ofx",
              formato: "ofx",
              total_linhas: 3,
              candidatas_baixa: 2,
              ignoradas: 1,
              criado_em: "2026-11-19T10:00:00.000Z",
            },
          ],
        });
      }
      if (u.endsWith("/conciliacao/arquivos") && metodo === "POST") {
        return respostaJson({
          arquivo: {
            id: 2,
            nome_arquivo: "extrato.ofx",
            formato: "ofx",
            total_linhas: 1,
            candidatas_baixa: 1,
            ignoradas: 0,
            criado_em: "2026-11-19T12:00:00.000Z",
          },
          itens: [],
        });
      }
      if (u.includes("/conciliacao/itens") && metodo === "GET") {
        return respostaJson({
          dados: [
            {
              id: 50,
              arquivo_id: 1,
              nome_arquivo: "retorno_nov.ofx",
              formato: "ofx",
              linha_numero: 1,
              tipo_ocorrencia: "06",
              nosso_numero: "COB-99",
              seu_numero: "CT00005",
              documento_ref: "DOC-1",
              data_ocorrencia: "2026-11-15",
              data_credito: "2026-11-16",
              valor_centavos: "100000",
              status: statusItem,
              cobranca_id: 101,
              cobranca_competencia: "2026-11",
              baixa_id: null,
              motivo_classificacao: "Competência fechada",
              justificativa_resolucao:
                statusItem === "resolvido" ? "Baixa lançada manualmente" : null,
              resolvido_por: null,
              resolvido_em: null,
              criado_em: "2026-11-19T10:00:00.000Z",
            },
          ],
          pagina: 1,
          limite: 50,
          total: 1,
        });
      }
      if (u.endsWith("/conciliacao/itens/50/resolver") && metodo === "POST") {
        statusItem = "resolvido";
        return respostaJson({ id: 50, status: "resolvido" });
      }
      return respostaJson({ dados: [], total: 0 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <MemoryRouter initialEntries={["/conciliacao"]}>
        <RotasApp sessaoInicial={sessaoPerfil("financeiro")} />
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole("heading", { name: "Conciliação bancária" }),
    ).toBeInTheDocument();
    expect((await screen.findAllByText("retorno_nov.ofx")).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("divergente").length).toBeGreaterThanOrEqual(1);

    // Resolver com justificativa curta falha validação
    fireEvent.click(screen.getByRole("button", { name: "Resolver" }));
    const drawer = await screen.findByRole("dialog");
    const inputJust = within(drawer).getByLabelText(/Justificativa da resolução/i);
    fireEvent.change(inputJust, { target: { value: "ok" } });
    fireEvent.click(within(drawer).getByRole("button", { name: "Confirmar resolução" }));
    expect(
      await within(drawer).findByText(/Justificativa deve ter pelo menos 5 caracteres/i),
    ).toBeInTheDocument();

    fireEvent.change(inputJust, { target: { value: "Baixa lançada manualmente no mês aberto" } });
    fireEvent.click(within(drawer).getByRole("button", { name: "Confirmar resolução" }));

    await waitFor(() => {
      expect(postCalls.some((c) => c.url.includes("/conciliacao/itens/50/resolver"))).toBe(true);
    });

    // Upload via formulário de texto/arquivo
    fireEvent.click(screen.getByRole("button", { name: "Enviar arquivo CNAB/OFX" }));
    const drawerEnvio = await screen.findByRole("dialog");
    fireEvent.change(within(drawerEnvio).getByLabelText(/Nome do arquivo/i), {
      target: { value: "extrato.ofx" },
    });
    fireEvent.change(within(drawerEnvio).getByLabelText(/Conteúdo do arquivo/i), {
      target: { value: "<OFX><STMTTRN><TRNAMT>1000.00</TRNAMT></STMTTRN></OFX>" },
    });
    fireEvent.click(within(drawerEnvio).getByRole("button", { name: "Processar arquivo" }));

    await waitFor(() => {
      expect(postCalls.some((c) => c.url.endsWith("/conciliacao/arquivos"))).toBe(true);
    });
  });

  it("exibe todas integrações com selo Desligado e motivo curto em /integracoes, bloqueando não-gestor", async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.includes("/avisos/contador")) {
        return respostaJson({ nao_lidos: 0 });
      }
      if (u.endsWith("/integracoes")) {
        return respostaJson({
          dados: [
            {
              nome: "boleto_pix",
              titulo: "Gateway Boleto e Pix",
              status: "Desligado",
              afirmaEnvio: false,
              motivo: "Sem credencial bancária configurada nesta versão",
            },
            {
              nome: "whatsapp_api",
              titulo: "WhatsApp API Oficial",
              status: "Desligado",
              afirmaEnvio: false,
              motivo: "Canal automático desligado; utilização somente via link manual wa.me",
            },
          ],
        });
      }
      if (u.includes("/integracoes/boleto_pix/teste") && init?.method === "POST") {
        return respostaJson(
          {
            erro: {
              codigo: "DESLIGADO",
              mensagem:
                "Gateway Boleto e Pix indisponível: Sem credencial bancária configurada nesta versão",
            },
          },
          503,
        );
      }
      return respostaJson({});
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <MemoryRouter initialEntries={["/integracoes"]}>
        <RotasApp sessaoInicial={sessaoPerfil("financeiro")} />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Permissão insuficiente/i)).toBeInTheDocument();

    cleanup();

    render(
      <MemoryRouter initialEntries={["/integracoes"]}>
        <RotasApp sessaoInicial={sessaoPerfil("gestor")} />
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole("heading", { name: "Integrações externas" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("Gateway Boleto e Pix")).toBeInTheDocument();
    expect(screen.getByText("WhatsApp API Oficial")).toBeInTheDocument();
    expect(screen.getAllByText("Desligado").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/enviado/i)).not.toBeInTheDocument();

    const botoesTestar = screen.getAllByRole("button", { name: /Verificar status/i });
    const primeiroBotao = botoesTestar[0];
    if (primeiroBotao) {
      fireEvent.click(primeiroBotao);
    }

    expect(
      (await screen.findAllByText(/Sem credencial bancária configurada nesta versão/i)).length,
    ).toBeGreaterThan(0);
  });
});
