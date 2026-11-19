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
    modulos: ["nucleo", "cadastros", "placas", "contratos", "financeiro", "avisos", "ajuda"],
    permissoes: {},
    csrf: "csrf-ct",
  };
}

describe("10.6 — Contratos e garantias (100% inquilinos, ficha, garantia pendente, reajuste 60d + carta PDF, rescisão simulada)", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("valida cotas de inquilinos somando 100% no formulário de contrato", async () => {
    const mutacoes: Array<{ url: string; body: unknown }> = [];
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (init?.method === "POST") {
        mutacoes.push({ url: u, body: JSON.parse(String(init.body ?? "{}")) });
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
      if (u.includes("/pessoas")) {
        return respostaJson({
          dados: [{ id: 20, codigo: "IQ00020", nome: "Lucas Inquilino" }],
          total: 1,
        });
      }
      if (u.endsWith("/contratos") && init?.method === "POST") {
        return respostaJson({ id: 5, codigo: "CT00005" }, 201);
      }
      return respostaJson({ dados: [], total: 0 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <MemoryRouter initialEntries={["/contratos/novo"]}>
        <RotasApp sessaoInicial={sessaoGestor()} />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: /Novo contrato/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/AP00010/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/^Imóvel/i), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText(/^Inquilino/i), { target: { value: "20" } });
    fireEvent.change(screen.getByLabelText(/Cota do inquilino \(%\)/i), {
      target: { value: "70" },
    });
    fireEvent.change(screen.getByLabelText(/Aluguel mensal \(R\$\)/i), {
      target: { value: "2.500,00" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Salvar contrato/i }));

    expect(await screen.findByText(/devem somar exatamente 100%/i)).toBeInTheDocument();
    expect(mutacoes.length).toBe(0);

    fireEvent.change(screen.getByLabelText(/Cota do inquilino \(%\)/i), {
      target: { value: "100" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Salvar contrato/i }));

    await waitFor(() => {
      expect(mutacoes.some((m) => m.url.endsWith("/contratos"))).toBe(true);
    });
    const payload = mutacoes[0]?.body as { aluguel_centavos: string };
    expect(payload.aluguel_centavos).toBe("250000");
  });

  it("exibe ficha com PDF modelo/carta em nova aba, garantia pendente, projeção 60 dias e simulação de rescisão", async () => {
    const mutacoes: Array<{ url: string }> = [];
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (init?.method && init.method !== "GET") {
        mutacoes.push({ url: u });
      }
      if (u.includes("/avisos/contador")) {
        return respostaJson({ nao_lidos: 0 });
      }
      if (u.includes("/contratos/a-reajustar")) {
        return respostaJson({
          referencia: "2026-11-19",
          horizonte: 60,
          dados: [
            {
              contrato_id: 5,
              contrato_codigo: "CT00005",
              imovel_codigo: "AP00010",
              status: "ativo",
              data_base: "2025-12-01",
              proximo_aniversario: "2026-12-01",
              indice_reajuste: "IGP-M",
              aluguel_atual_centavos: "250000",
            },
          ],
          total: 1,
        });
      }
      if (u.includes("/garantias/pendencias")) {
        return respostaJson({ dados: [], total: 0 });
      }
      if (u.includes("/indices-economicos")) {
        return respostaJson({ dados: [], total: 0 });
      }
      if (u.includes("/modelos-contrato")) {
        return respostaJson({ dados: [], total: 0 });
      }
      if (u.endsWith("/contratos/5")) {
        return respostaJson({
          id: 5,
          codigo: "CT00005",
          imovel_id: 10,
          imovel_codigo: "AP00010",
          imovel_endereco: "Rua A, 100",
          fiador_id: null,
          status: "pendente",
          tipo_locacao: "residencial",
          inicio: "2025-12-01",
          fim: "2028-11-30",
          data_base: "2025-12-01",
          dia_vencimento: 5,
          aluguel_centavos: "250000",
          taxa_adm_pb: 1000,
          indice_reajuste: "IGP-M",
          multa_rescisao_meses: 3,
          multa_rescisao_centavos: null,
          observacoes: null,
          campos: {},
          ativado_em: null,
          encerrado_em: null,
          versao: 1,
          criado_em: "2025-12-01T10:00:00.000Z",
          atualizado_em: "2025-12-01T10:00:00.000Z",
          deletado_em: null,
          inquilinos: [
            {
              pessoa_id: 20,
              codigo: "IQ00020",
              nome: "Lucas Inquilino",
              cota_pb: 10000,
              ativo: true,
            },
          ],
        });
      }
      if (u.endsWith("/contratos/5/linha-do-tempo")) {
        return respostaJson({ dados: [], total: 0 });
      }
      if (u.endsWith("/contratos/5/reajustes")) {
        return respostaJson({
          id: 33,
          contrato_id: 5,
          competencia: "2026-12",
          indice: "IGP-M",
          aluguel_reajustado_centavos: "275000",
        });
      }
      if (u.endsWith("/contratos/5/rescisao/simulacao")) {
        return respostaJson({
          data_rescisao: "2026-12-15",
          fim_inclusivo: true,
          dias_do_contrato: 1096,
          dias_cumpridos: 380,
          dias_que_faltam: 716,
          multa_integral_centavos: "750000",
          multa_proporcional_centavos: "489964",
        });
      }
      if (u.endsWith("/contratos/5/rescisao")) {
        return respostaJson({ contrato: { id: 5, status: "rescindido" } });
      }
      if (u.includes("/contratos") && (init?.method ?? "GET") === "GET") {
        return respostaJson({
          dados: [
            {
              id: 5,
              codigo: "CT00005",
              imovel_id: 10,
              imovel_codigo: "AP00010",
              imovel_endereco: "Rua A, 100",
              status: "pendente",
              aluguel_centavos: "250000",
              inicio: "2025-12-01",
              fim: "2028-11-30",
              indice_reajuste: "IGP-M",
              inquilinos: [],
            },
          ],
          total: 1,
        });
      }
      return respostaJson({ dados: [], total: 0 });
    });
    vi.stubGlobal("fetch", fetchMock);

    // 1) Lista /contratos e aba Reajustes 60 dias
    const { unmount } = render(
      <MemoryRouter initialEntries={["/contratos"]}>
        <RotasApp sessaoInicial={sessaoGestor()} />
      </MemoryRouter>,
    );
    expect(await screen.findByText("CT00005")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Reajustes \(60 dias\)/i }));
    expect(await screen.findByText("2026-12-01")).toBeInTheDocument();
    unmount();

    // 2) Ficha /contratos/5 -> PDF em nova aba, reajuste + carta PDF, simulação de rescisão
    render(
      <MemoryRouter initialEntries={["/contratos/5"]}>
        <RotasApp sessaoInicial={sessaoGestor()} />
      </MemoryRouter>,
    );

    const linkPdfModelo = await screen.findByRole("link", { name: /Emitir contrato PDF/i });
    expect(linkPdfModelo).toHaveAttribute("target", "_blank");
    expect(linkPdfModelo.getAttribute("href")).toContain(
      "/api/v1/contratos/5/documentos/modelo.pdf",
    );

    // Aba Reajustes -> aplica e mostra carta PDF em nova aba
    fireEvent.click(screen.getByRole("tab", { name: /^Reajustes$/i }));
    fireEvent.change(screen.getByLabelText(/Competência de reajuste/i), {
      target: { value: "2026-12" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Aplicar reajuste/i }));
    const linkCarta = await screen.findByRole("link", { name: /Carta de reajuste PDF/i });
    expect(linkCarta).toHaveAttribute("target", "_blank");
    expect(linkCarta.getAttribute("href")).toContain("/api/v1/contratos/5/reajustes/33/carta.pdf");

    // Aba Rescisão -> simula sem gravar
    fireEvent.click(screen.getByRole("tab", { name: /^Rescisão$/i }));
    fireEvent.change(screen.getByLabelText(/Data da rescisão/i), {
      target: { value: "2026-12-15" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Simular rescisão/i }));
    expect(await screen.findByText(/R\$ 4\.899,64/i)).toBeInTheDocument();
    expect(mutacoes.some((m) => m.url.endsWith("/contratos/5/rescisao"))).toBe(false);

    // Efetivar rescisão com confirmação
    fireEvent.click(screen.getByRole("button", { name: /Efetivar rescisão/i }));
    const dlg = document.querySelector("dialog[open]") as HTMLElement;
    fireEvent.click(within(dlg).getByRole("button", { name: /Confirmar/i }));
    await waitFor(() => {
      expect(mutacoes.some((m) => m.url.endsWith("/contratos/5/rescisao"))).toBe(true);
    });
  });
});
