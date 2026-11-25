import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RespostaSessao } from "../api/cliente.js";
import { ProvedorToast } from "../design/index.js";
import { ShellApp } from "./ShellApp.js";

function criarSessaoTeste(parcial: Partial<RespostaSessao> = {}): RespostaSessao {
  return {
    usuario: {
      id: 1,
      nome: "Maria Gestora",
      email: "gestor@pinciara.local",
      perfil: "gestor",
    },
    modulos: [
      "nucleo",
      "cadastros",
      "placas",
      "comercial",
      "contratos",
      "financeiro",
      "operacoes",
      "produtividade",
      "negocios",
      "indicadores",
      "avisos",
      "ajuda",
    ],
    permissoes: {},
    csrf: "csrf-teste",
    ...parcial,
  };
}

describe("Navegação principal, busca global e avisos", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("oculta itens sem permissão ou de módulo desligado e exibe Dashboards/Administração só para gestor e comercial", () => {
    const sessaoComercial = criarSessaoTeste({
      usuario: {
        id: 2,
        nome: "João Corretor",
        email: "joao@pinciara.local",
        perfil: "administrativo",
      },
      modulos: ["nucleo", "cadastros", "comercial", "ajuda", "avisos"],
      permissoes: {
        comercial: ["ler", "escrever"],
      },
    });

    const { rerender } = render(
      <MemoryRouter initialEntries={["/comercial"]}>
        <ProvedorToast>
          <ShellApp sessao={sessaoComercial} onLogout={vi.fn()}>
            <h1>Leads</h1>
          </ShellApp>
        </ProvedorToast>
      </MemoryRouter>,
    );

    const nav = screen.getByRole("navigation", { name: /Principal/i });
    expect(within(nav).getByRole("menuitem", { name: "Início" })).toBeInTheDocument();
    expect(within(nav).getByRole("menuitem", { name: "Comercial" })).toBeInTheDocument();
    expect(within(nav).getByRole("menuitem", { name: "Ajuda" })).toBeInTheDocument();

    // Sem permissão ou módulo desligado -> não aparece
    expect(within(nav).queryByRole("menuitem", { name: "Financeiro" })).not.toBeInTheDocument();
    expect(within(nav).queryByRole("menuitem", { name: "Cadastros" })).not.toBeInTheDocument();
    expect(within(nav).queryByRole("menuitem", { name: "Dashboards" })).not.toBeInTheDocument();
    expect(within(nav).queryByRole("menuitem", { name: "Administração" })).not.toBeInTheDocument();

    // Gestor com todos os módulos ativos vê Dashboards e Administração
    const sessaoGestor = criarSessaoTeste();
    rerender(
      <MemoryRouter initialEntries={["/"]}>
        <ProvedorToast>
          <ShellApp sessao={sessaoGestor} onLogout={vi.fn()}>
            <h1>Início</h1>
          </ShellApp>
        </ProvedorToast>
      </MemoryRouter>,
    );

    expect(within(nav).getByRole("menuitem", { name: "Dashboards" })).toBeInTheDocument();
    expect(within(nav).getByRole("menuitem", { name: "Administração" })).toBeInTheDocument();

    // Gestor com fin/adm/ajuda desligados não vê Contratos, Financeiro, Operações nem Ajuda
    const sessaoGestorSemFinAdm = criarSessaoTeste({
      modulos: [
        "nucleo",
        "cadastros",
        "placas",
        "comercial",
        "produtividade",
        "negocios",
        "indicadores",
        "avisos",
      ],
    });
    rerender(
      <MemoryRouter initialEntries={["/"]}>
        <ProvedorToast>
          <ShellApp sessao={sessaoGestorSemFinAdm} onLogout={vi.fn()}>
            <h1>Início</h1>
          </ShellApp>
        </ProvedorToast>
      </MemoryRouter>,
    );

    expect(within(nav).queryByRole("menuitem", { name: "Contratos" })).not.toBeInTheDocument();
    expect(within(nav).queryByRole("menuitem", { name: "Financeiro" })).not.toBeInTheDocument();
    expect(within(nav).queryByRole("menuitem", { name: "Operações" })).not.toBeInTheDocument();
    expect(within(nav).queryByRole("menuitem", { name: "Ajuda" })).not.toBeInTheDocument();
    expect(within(nav).getByRole("menuitem", { name: "Comercial" })).toBeInTheDocument();
    expect(within(nav).getByRole("menuitem", { name: "Dashboards" })).toBeInTheDocument();
  });

  it("navega pelo menu lateral via teclado (setas, Home/End, Esc) e renderiza migalhas fora do cabeçalho", () => {
    render(
      <MemoryRouter initialEntries={["/cadastros/imoveis"]}>
        <ProvedorToast>
          <ShellApp
            sessao={criarSessaoTeste()}
            migalhas={[
              { texto: "Início", para: "/" },
              { texto: "Cadastros", para: "/cadastros/imoveis" },
              { texto: "Imóveis" },
            ]}
            onLogout={vi.fn()}
          >
            <h1>Imóveis</h1>
          </ShellApp>
        </ProvedorToast>
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: "Ir para o conteúdo" })).toHaveAttribute(
      "href",
      "#main-content",
    );

    // Migalhas estão no cabeçalho da página (main), NÃO dentro da banner
    const banner = screen.getByRole("banner");
    expect(
      within(banner).queryByRole("navigation", { name: /Localização/i }),
    ).not.toBeInTheDocument();
    const migalhaNav = screen.getByRole("navigation", { name: /Localização/i });
    expect(within(migalhaNav).getByText("Imóveis")).toBeInTheDocument();

    const nav = screen.getByRole("navigation", { name: /Principal/i });
    const itemInicio = within(nav).getByRole("menuitem", { name: "Início" });
    const itemCadastros = within(nav).getByRole("menuitem", { name: "Cadastros" });
    const itemAjuda = within(nav).getByRole("menuitem", { name: "Ajuda" });
    itemInicio.focus();
    fireEvent.keyDown(itemInicio, { key: "ArrowDown" });
    expect(document.activeElement).toBe(itemCadastros);

    fireEvent.keyDown(itemCadastros, { key: "ArrowRight" });
    const subImoveis = screen.getByRole("menuitem", { name: "Imóveis" });
    expect(document.activeElement).toBe(subImoveis);

    fireEvent.keyDown(subImoveis, { key: "Escape" });
    expect(document.activeElement).toBe(itemCadastros);
    expect(screen.queryByRole("menuitem", { name: "Imóveis" })).not.toBeInTheDocument();

    fireEvent.keyDown(itemCadastros, { key: "End" });
    expect(document.activeElement).toBe(itemAjuda);

    fireEvent.keyDown(itemAjuda, { key: "Home" });
    expect(document.activeElement).toBe(itemInicio);
  });

  it("recolhe e expande a sidebar, persiste o estado e rotula os ícones quando recolhida", () => {
    localStorage.clear();
    const montar = () => (
      <MemoryRouter initialEntries={["/"]}>
        <ProvedorToast>
          <ShellApp sessao={criarSessaoTeste()} onLogout={vi.fn()}>
            <h1>Início</h1>
          </ShellApp>
        </ProvedorToast>
      </MemoryRouter>
    );
    const { unmount } = render(montar());

    const toggle = screen.getByRole("button", { name: "Recolher menu lateral" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAttribute("aria-controls", "sidebar-nav");
    expect(document.querySelector(".app-shell")).toHaveAttribute("data-sidebar", "expandida");

    fireEvent.click(toggle);
    const expandir = screen.getByRole("button", { name: "Expandir menu lateral" });
    expect(expandir).toHaveAttribute("aria-expanded", "false");
    expect(document.querySelector(".app-shell")).toHaveAttribute("data-sidebar", "recolhida");
    expect(screen.getByRole("menuitem", { name: "Comercial" })).toHaveAttribute(
      "aria-label",
      "Comercial",
    );
    expect(localStorage.getItem("pinciara:sidebar-recolhida")).toBe("1");

    // Persistência: nova montagem lê o estado salvo
    unmount();
    render(montar());
    expect(document.querySelector(".app-shell")).toHaveAttribute("data-sidebar", "recolhida");

    fireEvent.click(screen.getByRole("button", { name: "Expandir menu lateral" }));
    expect(localStorage.getItem("pinciara:sidebar-recolhida")).toBe("0");
    expect(document.querySelector(".app-shell")).toHaveAttribute("data-sidebar", "expandida");
  });

  it("menu móvel abre com aria-controls, devolve o foco ao fechar e botão de tema tem rótulo fixo", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <ProvedorToast>
          <ShellApp sessao={criarSessaoTeste()} onLogout={vi.fn()}>
            <h1>Início</h1>
          </ShellApp>
        </ProvedorToast>
      </MemoryRouter>,
    );

    expect(screen.getByRole("button", { name: "Tema escuro" })).toHaveAttribute("aria-pressed");

    const gatilho = screen.getByRole("button", { name: "Abrir menu de navegação" });
    expect(gatilho).toHaveAttribute("aria-controls", "menu-movel");
    gatilho.focus();
    fireEvent.click(gatilho);
    expect(document.getElementById("menu-movel")).not.toBeNull();

    fireEvent.keyDown(document.getElementById("menu-movel") as HTMLElement, { key: "Escape" });
    await waitFor(() => expect(document.getElementById("menu-movel")).toBeNull());
    expect(gatilho).toHaveFocus();
  });

  it("abre busca global com Ctrl+K mostrando CPF mascarado e exibe contador no sino de avisos", async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (String(url).includes("/avisos/contador")) {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ nao_lidos: 3 }),
        };
      }
      if (String(url).includes("/avisos?")) {
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              dados: [
                {
                  id: 10,
                  tipo: "vencimento",
                  mensagem: "Seguro SE00001 vence em 20 dias",
                  link: "/operacoes",
                  lido_em: null,
                  criado_em: "2026-11-18T12:00:00.000Z",
                },
              ],
              nao_lidos: 3,
              total: 1,
            }),
        };
      }
      if (String(url).includes("/busca?")) {
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              dados: [
                {
                  entidade: "pessoa",
                  id: 7,
                  codigo: "PE00007",
                  titulo: "Carlos Silva",
                  subtitulo: "Proprietário",
                  documentoMascarado: "***.456.789-**",
                  rota: "/cadastros/pessoas/7",
                },
              ],
              total: 1,
            }),
        };
      }
      return { ok: true, status: 200, text: async () => JSON.stringify({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    const sessaoGestor = criarSessaoTeste();
    render(
      <MemoryRouter initialEntries={["/"]}>
        <ProvedorToast>
          <ShellApp sessao={sessaoGestor} onLogout={vi.fn()}>
            <h1>Início</h1>
          </ShellApp>
        </ProvedorToast>
      </MemoryRouter>,
    );

    // Sino mostra contador carregado e link aponta para /avisos
    const btnSino = await screen.findByRole("button", { name: /Avisos \(3 não lidos\)/i });
    fireEvent.click(btnSino);
    const linkAvisos = await screen.findByRole("link", {
      name: /Ver todos os avisos e preferências/i,
    });
    expect(linkAvisos).toHaveAttribute("href", "/avisos");

    // Abre Ctrl+K
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    const modalBusca = document.querySelector("dialog.modal-busca");
    expect(modalBusca).toHaveAttribute("open");

    const inputBusca = within(modalBusca as HTMLElement).getByRole("searchbox");
    fireEvent.change(inputBusca, { target: { value: "Carlos" } });

    await waitFor(() => {
      expect(within(modalBusca as HTMLElement).getByText("PE00007")).toBeInTheDocument();
      expect(
        within(modalBusca as HTMLElement).getByText(/\*\*\*\.456\.789-\*\*/),
      ).toBeInTheDocument();
    });
  });
});
