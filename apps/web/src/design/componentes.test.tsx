import { readdirSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RotasApp } from "../app/App.js";
import { BarraAbas, Botao } from "./index.js";

function listarArquivosCodigo(diretorio: string): string[] {
  const saida: string[] = [];
  for (const entrada of readdirSync(diretorio)) {
    const completo = resolve(diretorio, entrada);
    const st = statSync(completo);
    if (st.isDirectory()) {
      saida.push(...listarArquivosCodigo(completo));
    } else if (/\.(ts|tsx|css)$/.test(entrada) && !completo.endsWith("componentes.test.tsx")) {
      saida.push(completo);
    }
  }
  return saida;
}

describe("Design System e componentes base", () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.theme;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("proíbe emojis e símbolos decorativos (▲ ▼ ● ✓ ✗ ⚠ →) em todo código de apps/web/src", () => {
    const srcDir = resolve(process.cwd(), "src");
    const arquivos = listarArquivosCodigo(srcDir);
    const proibidos = /[\p{Extended_Pictographic}\u25B2\u25BC\u25CF\u2713\u2717\u26A0\u2192]/u;
    const violacoes: string[] = [];

    for (const arq of arquivos) {
      const conteudo = readFileSync(arq, "utf8");
      if (proibidos.test(conteudo)) {
        violacoes.push(arq);
      }
    }

    expect(violacoes).toEqual([]);
  });

  it("renderiza a página /design nos modos claro e escuro e interage com drawer, confirmação, kanban, árvore e toast", async () => {
    render(
      <MemoryRouter initialEntries={["/design"]}>
        <RotasApp />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: /^Sistema de Design$/i })).toBeInTheDocument();

    // Presença dos blocos do DESIGN §5: KPI com seta+texto, selos, tabela .data-table, faixa Desligado, 4 estados, formulário, kanban, árvore
    expect(screen.getByText(/Taxa de ocupação/i)).toBeInTheDocument();
    expect(screen.getByText(/\+4,2 pp vs mês anterior/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Em dia/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Sem credencial configurada/i)).toBeInTheDocument();

    // 4 estados obrigatórios na vitrine
    expect(screen.getByText(/Carregando dados/i)).toBeInTheDocument();
    expect(screen.getByText(/Ainda não há registros/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Tentar de novo/i })).toBeInTheDocument();
    expect(screen.getByText(/Acesso restrito para este perfil/i)).toBeInTheDocument();

    // Tabela .data-table com seleção em lote
    const tabela = document.querySelector("table.data-table");
    expect(tabela).not.toBeNull();
    const checks = within(tabela as HTMLElement).getAllByRole("checkbox");
    expect(checks.length).toBeGreaterThanOrEqual(2);
    if (checks[1]) {
      fireEvent.click(checks[1]);
    }
    expect(screen.getByText(/1 selecionado/i)).toBeInTheDocument();

    // Kanban acessível via <select> alternativo
    const selectMover = screen.getByLabelText(/Mover cartão Revisar contrato CT0001/i);
    fireEvent.change(selectMover, { target: { value: "em_andamento" } });
    expect(
      screen.getAllByText(/Cartão #1 movido para em_andamento/i).length,
    ).toBeGreaterThanOrEqual(1);

    // Árvore operável por clique/teclado
    const itemArvore = screen.getByRole("treeitem", { name: /Contratos ativos/i });
    expect(itemArvore).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(itemArvore);
    expect(itemArvore).toHaveAttribute("aria-expanded", "true");

    // Drawer 440px abre e fecha com Esc
    const btnDrawer = screen.getByRole("button", { name: /Abrir drawer 440 px/i });
    fireEvent.click(btnDrawer);
    const dialogDrawer = document.querySelector("dialog.drawer-440");
    expect(dialogDrawer).not.toBeNull();
    expect(dialogDrawer).toHaveAttribute("open");
    fireEvent.click(within(dialogDrawer as HTMLElement).getByRole("button", { name: /Fechar/i }));
    await waitFor(() => {
      expect(document.querySelector("dialog.drawer-440")).toBeNull();
    });

    // Confirmação destrutiva cita nome do objeto
    fireEvent.click(screen.getByRole("button", { name: /Abrir confirmação destrutiva/i }));
    const modalConf = document.querySelector("dialog.modal-confirmacao");
    expect(modalConf).toHaveAttribute("open");
    expect(
      within(modalConf as HTMLElement).getByText(/Isto apaga Imóvel IM00042: vai para a lixeira/i),
    ).toBeInTheDocument();
    fireEvent.click(within(modalConf as HTMLElement).getByRole("button", { name: /Cancelar/i }));
    await waitFor(() => {
      expect(document.querySelector("dialog.modal-confirmacao")).toBeNull();
    });

    // Toast explícito
    fireEvent.click(screen.getByRole("button", { name: /Exibir toast de sucesso/i }));
    expect(screen.getAllByText(/Alteração salva com sucesso/i).length).toBeGreaterThanOrEqual(1);

    // Alternar para tema escuro na própria /design
    const btnTema = screen.getByRole("button", { name: /Tema/i });
    fireEvent.click(btnTema);
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("navega BarraAbas por teclado com ArrowRight, ArrowLeft, Home e End", () => {
    const onMudar = vi.fn();
    render(
      <BarraAbas
        abas={[
          { id: "a", rotulo: "Aba A" },
          { id: "b", rotulo: "Aba B" },
          { id: "c", rotulo: "Aba C" },
        ]}
        ativa="a"
        rotulo="Seções de teste"
        onMudar={onMudar}
      />,
    );

    const abaA = screen.getByRole("tab", { name: "Aba A" });
    const abaB = screen.getByRole("tab", { name: "Aba B" });
    expect(abaA).toHaveAttribute("aria-selected", "true");
    expect(abaA).toHaveAttribute("tabindex", "0");
    expect(abaB).toHaveAttribute("tabindex", "-1");

    fireEvent.keyDown(abaA, { key: "ArrowRight" });
    expect(onMudar).toHaveBeenCalledWith("b");
    fireEvent.keyDown(abaA, { key: "End" });
    expect(onMudar).toHaveBeenCalledWith("c");
    fireEvent.keyDown(abaB, { key: "Home" });
    expect(onMudar).toHaveBeenCalledWith("a");
    fireEvent.keyDown(abaA, { key: "ArrowLeft" });
    expect(onMudar).toHaveBeenCalledWith("c");
  });

  it("renderiza variantes do Botao com disabled e aria-busy quando carregando", () => {
    render(
      <div>
        <Botao variante="primario" tamanho="grande">
          Salvar
        </Botao>
        <Botao variante="terciario" tamanho="pequeno">
          Detalhes
        </Botao>
        <Botao variante="perigo" carregando>
          Excluir
        </Botao>
      </div>,
    );

    expect(screen.getByRole("button", { name: "Salvar" })).toHaveClass("btn-primario", "btn-lg");
    expect(screen.getByRole("button", { name: "Detalhes" })).toHaveClass("btn-terciario", "btn-sm");
    const btnPerigo = screen.getByRole("button", { name: "Excluir" });
    expect(btnPerigo).toHaveClass("btn-perigo");
    expect(btnPerigo).toBeDisabled();
    expect(btnPerigo).toHaveAttribute("aria-busy", "true");
  });
});
