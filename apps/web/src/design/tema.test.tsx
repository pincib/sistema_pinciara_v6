import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RotasApp } from "../app/App.js";

function configurarMatchMedia(prefereEscuro: boolean): void {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("prefers-color-scheme: dark") ? prefereEscuro : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe("Tema e esqueleto do frontend", () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.theme;
    document.head.innerHTML = '<meta name="color-scheme" content="light dark">';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("respeita prefers-color-scheme quando não há escolha salva e alterna data-theme ao clicar", () => {
    configurarMatchMedia(true);

    render(
      <MemoryRouter>
        <RotasApp />
      </MemoryRouter>,
    );

    // Sem escolha salva: não força data-theme, mantém meta "light dark" (CSS :not([data-theme="light"]) aplica escuro)
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(document.querySelector('meta[name="color-scheme"]')?.getAttribute("content")).toBe(
      "light dark",
    );

    const botao = screen.getByRole("button", { name: /tema/i });
    expect(botao).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(botao);

    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem("pinciara:tema")).toBe("light");
    expect(document.querySelector('meta[name="color-scheme"]')?.getAttribute("content")).toBe(
      "light",
    );

    // Clicar novamente volta ao padrão do sistema (escuro) removendo escolha salva
    fireEvent.click(botao);
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(localStorage.getItem("pinciara:tema")).toBeNull();
  });

  it("define tokens CSS do DESIGN para claro, escuro por sistema e escuro explícito", () => {
    const css = readFileSync(resolve(process.cwd(), "src/design/tokens.css"), "utf8");
    expect(css).toContain(":root");
    expect(css).toContain(':root:not([data-theme="light"])');
    expect(css).toContain(':root[data-theme="dark"]');
    expect(css).toContain("--primary: #0466c8");
    expect(css).toContain("--primary: #48cae4");
    expect(css).toContain("--bg: #001233");
  });
});
