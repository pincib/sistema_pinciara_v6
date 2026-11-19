import { formatarReais } from "@pinciara/shared";
import { CheckCircle2, Moon, Sun } from "lucide-react";
import type { ReactNode } from "react";
import { BrowserRouter, Link, Route, Routes } from "react-router";
import type { RespostaSessao } from "../api/cliente.js";
import { ProvedorToast } from "../design/index.js";
import { useTema } from "../design/tema.js";
import { VitrineDesignPage } from "../design/VitrineDesignPage.js";
import { ShellApp } from "../shell/ShellApp.js";

function MolduraSimples({ children }: { children: ReactNode }) {
  const { efetivo, alternar } = useTema();
  const ehEscuro = efetivo === "dark";

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Ir para o conteúdo
      </a>

      <header className="topbar">
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <Link className="topbar-marca" to="/">
            Plataforma Pinciara v6
          </Link>
          <nav aria-label="Navegação rápida">
            <Link className="btn-nav" to="/design" style={{ textDecoration: "none" }}>
              Design System
            </Link>
          </nav>
        </div>

        <button type="button" className="btn-nav" onClick={alternar} aria-pressed={ehEscuro}>
          {ehEscuro ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
          <span>{ehEscuro ? "Tema escuro" : "Tema claro"}</span>
        </button>
      </header>

      <main id="main-content" className="pagina-container">
        {children}
      </main>
    </div>
  );
}

function PaginaInicialExemplo() {
  return (
    <MolduraSimples>
      <section className="cartao" aria-labelledby="titulo-inicio">
        <h1 id="titulo-inicio" className="titulo-pagina">
          Base visual da Plataforma Pinciara v6
        </h1>
        <p className="texto-apoio">
          Ambiente desktop preparado com os tokens oficiais e cliente tipado. Exemplo monetário:{" "}
          <span className="num">{formatarReais(150000n)}</span>.
        </p>
        <div className="selo-ok">
          <CheckCircle2 size={16} aria-hidden="true" />
          <span>Sistema pronto para módulos</span>
        </div>
      </section>
    </MolduraSimples>
  );
}

const SESSAO_VITRINE_SHELL: RespostaSessao = {
  usuario: {
    id: 1,
    nome: "Gestão Pinciara",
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
  csrf: "vitrine",
};

export function RotasApp() {
  return (
    <ProvedorToast>
      <Routes>
        <Route path="/" element={<PaginaInicialExemplo />} />
        <Route
          path="/design"
          element={
            <MolduraSimples>
              <VitrineDesignPage />
            </MolduraSimples>
          }
        />
        <Route
          path="/design/shell"
          element={
            <ShellApp
              sessao={SESSAO_VITRINE_SHELL}
              migalhas={[{ texto: "Início", para: "/" }, { texto: "Shell" }]}
            >
              <section className="cartao" aria-labelledby="titulo-vitrine-shell">
                <h1 id="titulo-vitrine-shell" className="titulo-pagina">
                  Shell de Navegação Desktop
                </h1>
                <p className="texto-apoio">
                  Demonstração do shell com menu por permissão, busca Ctrl+K e sino de avisos.
                </p>
              </section>
            </ShellApp>
          }
        />
        <Route path="*" element={<PaginaInicialExemplo />} />
      </Routes>
    </ProvedorToast>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <RotasApp />
    </BrowserRouter>
  );
}
