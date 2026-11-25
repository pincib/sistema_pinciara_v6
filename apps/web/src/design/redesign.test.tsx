import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Botao, ConfirmacaoDialog, TabelaDados } from "./index.js";

const RAIZ_SRC = resolve(process.cwd(), "src");
const TOKENS = readFileSync(resolve(RAIZ_SRC, "design/tokens.css"), "utf8");

function listarCss(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) {
      return listarCss(caminho);
    }
    return caminho.endsWith(".css") ? [caminho] : [];
  });
}

function extrairBloco(css: string, seletor: string): string {
  const inicio = css.indexOf(`${seletor} {`);
  if (inicio < 0) {
    throw new Error(`Bloco ${seletor} ausente em tokens.css`);
  }
  return css.slice(inicio, css.indexOf("\n}", inicio));
}

function lerTokens(bloco: string): Record<string, string> {
  const mapa: Record<string, string> = {};
  for (const m of bloco.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    mapa[m[1] as string] = m[2] as string;
  }
  return mapa;
}

function luminancia(hex: string): number {
  const canais = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return (
    0.2126 * (canais[0] as number) + 0.7152 * (canais[1] as number) + 0.0722 * (canais[2] as number)
  );
}

function razao(a: string, b: string): number {
  const [maior, menor] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return ((maior as number) + 0.05) / ((menor as number) + 0.05);
}

const TEMAS = {
  claro: lerTokens(extrairBloco(TOKENS, ":root")),
  escuro: lerTokens(extrairBloco(TOKENS, ':root[data-theme="dark"]')),
};
// Escuro herda do claro o que não redefine (escala azul, fontes não entram aqui).
const TEMAS_COMPLETOS = {
  claro: TEMAS.claro,
  escuro: { ...TEMAS.claro, ...TEMAS.escuro },
};

// [primeiro plano, fundo, mínimo]: 4.5 texto, 3 componentes e ícones (WCAG 2.1 AA)
const PARES: Array<[string, string, number]> = [
  ["text", "bg", 4.5],
  ["text", "surface", 4.5],
  ["text", "surface-2", 4.5],
  ["muted", "bg", 4.5],
  ["muted", "surface", 4.5],
  ["muted", "surface-2", 4.5],
  ["primary", "surface", 4.5],
  ["primary", "primary-soft", 4.5],
  ["on-primary", "primary", 4.5],
  ["on-primary", "primary-hover", 4.5],
  ["on-danger", "danger", 4.5],
  ["ok", "surface", 4.5],
  ["ok", "ok-soft", 4.5],
  ["warn", "surface", 4.5],
  ["warn", "warn-soft", 4.5],
  ["danger", "surface", 4.5],
  ["danger", "danger-soft", 4.5],
  ["info", "surface", 4.5],
  ["info", "info-soft", 4.5],
  ["nav-fg", "nav-bg", 4.5],
  ["nav-muted", "nav-bg", 4.5],
  ["nav-fg", "nav-hover", 4.5],
  ["nav-muted", "nav-hover", 4.5],
  ["nav-on-active", "nav-active", 4.5],
  ["nav-active", "nav-bg", 3],
  ["border-controle", "surface", 3],
  ["border-controle", "bg", 3],
  ["focus", "surface", 3],
  ["focus", "bg", 3],
];

describe("contraste AA dos tokens", () => {
  for (const [tema, tokens] of Object.entries(TEMAS_COMPLETOS)) {
    it(`cumpre 4.5:1 (texto) e 3:1 (componentes) no tema ${tema}`, () => {
      for (const [fg, bg, minimo] of PARES) {
        const a = tokens[fg];
        const b = tokens[bg];
        expect(a, `token --${fg} (${tema})`).toBeDefined();
        expect(b, `token --${bg} (${tema})`).toBeDefined();
        expect(
          razao(a as string, b as string),
          `--${fg} sobre --${bg} no tema ${tema}`,
        ).toBeGreaterThanOrEqual(minimo);
      }
    });
  }

  it("o bloco escuro por preferência do sistema tem os mesmos valores do escuro explícito", () => {
    const sistema = lerTokens(extrairBloco(TOKENS, '  :root:not([data-theme="light"])'));
    expect(sistema).toEqual(TEMAS.escuro);
  });
});

describe("sem cor hardcoded fora de tokens.css", () => {
  it("nenhum CSS de módulo usa #hex, rgb(), rgba() ou hsl()", () => {
    const ofensores: string[] = [];
    for (const arquivo of listarCss(RAIZ_SRC)) {
      if (arquivo.endsWith("tokens.css")) {
        continue;
      }
      // data URIs de ícones SVG usam %23 e ficam fora da checagem
      const css = readFileSync(arquivo, "utf8").replace(/url\([^)]*\)/g, "");
      if (/#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(/.test(css)) {
        ofensores.push(arquivo);
      }
    }
    expect(ofensores).toEqual([]);
  });
});

function ExemploModal() {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAberto(true)}>
        Abrir
      </button>
      <ConfirmacaoDialog
        aberto={aberto}
        titulo="Excluir?"
        mensagem="Confirma?"
        onConfirmar={() => setAberto(false)}
        onCancelar={() => setAberto(false)}
      />
    </>
  );
}

describe("componentes base", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("botão: disabled, loading (aria-busy) e foco por teclado", () => {
    render(
      <>
        <Botao>Normal</Botao>
        <Botao disabled>Desligado</Botao>
        <Botao carregando>Salvando</Botao>
      </>,
    );
    const normal = screen.getByRole("button", { name: "Normal" });
    normal.focus();
    expect(normal).toHaveFocus();
    expect(screen.getByRole("button", { name: "Desligado" })).toBeDisabled();
    const carregando = screen.getByRole("button", { name: "Salvando" });
    expect(carregando).toBeDisabled();
    expect(carregando).toHaveAttribute("aria-busy", "true");
  });

  it("botão só com ícone exige aria-label para ter nome acessível", () => {
    render(
      <Botao aria-label="Excluir registro" icone={<svg aria-hidden="true" />}>
        {""}
      </Botao>,
    );
    expect(screen.getByRole("button", { name: "Excluir registro" })).toBeInTheDocument();
  });

  it("tabela: cabeçalho com th scope=col, ordenação focável e linhas renderizadas", () => {
    const onOrdenar = vi.fn();
    render(
      <TabelaDados
        legenda="Imóveis"
        linhas={[{ id: 1, nome: "Casa" }]}
        obterId={(l) => l.id}
        ordenacao={null}
        onOrdenar={onOrdenar}
        colunas={[{ chave: "nome", titulo: "Nome", ordenavel: true, renderizar: (l) => l.nome }]}
      />,
    );
    const cabecalho = screen.getByRole("columnheader", { name: /Nome/ });
    expect(cabecalho).toHaveAttribute("scope", "col");
    expect(cabecalho).toHaveAttribute("aria-sort", "none");
    const ordenar = within(cabecalho).getByRole("button");
    ordenar.focus();
    expect(ordenar).toHaveFocus();
    fireEvent.click(ordenar);
    expect(onOrdenar).toHaveBeenCalledWith("nome");
    expect(screen.getByRole("cell", { name: "Casa" })).toBeInTheDocument();
  });

  it("tabela vazia mantém o cabeçalho e nenhuma linha de dados", () => {
    render(
      <TabelaDados
        legenda="Vazia"
        linhas={[]}
        obterId={(l: { id: number }) => l.id}
        colunas={[{ chave: "id", titulo: "Código", renderizar: (l) => l.id }]}
      />,
    );
    expect(screen.getByRole("columnheader", { name: "Código" })).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(1);
  });

  it("modal de confirmação: abre como dialog e fecha com Esc (foco preso e retorno são do <dialog> nativo, conferidos no navegador)", async () => {
    render(<ExemploModal />);
    const gatilho = screen.getByRole("button", { name: "Abrir" });
    gatilho.focus();
    fireEvent.click(gatilho);

    const dialogo = document.querySelector("dialog.modal-confirmacao") as HTMLDialogElement;
    expect(dialogo).toHaveAttribute("open");
    expect(within(dialogo).getByRole("button", { name: "Cancelar" })).toBeInTheDocument();

    fireEvent.keyDown(dialogo, { key: "Escape" });
    await waitFor(() => expect(document.querySelector("dialog.modal-confirmacao")).toBeNull());
  });
});
