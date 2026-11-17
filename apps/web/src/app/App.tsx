import { formatarReais } from "@pinciara/shared";
import { CheckCircle2, Moon, Sun } from "lucide-react";
import { BrowserRouter, Route, Routes } from "react-router";
import { useTema } from "../design/tema.js";

function PaginaInicialExemplo() {
  const { efetivo, alternar } = useTema();
  const ehEscuro = efetivo === "dark";

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Ir para o conteúdo
      </a>

      <header className="topbar">
        <a className="topbar-marca" href="/">
          Plataforma Pinciara v6
        </a>

        <button type="button" className="btn-nav" onClick={alternar} aria-pressed={ehEscuro}>
          {ehEscuro ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
          <span>{ehEscuro ? "Tema escuro" : "Tema claro"}</span>
        </button>
      </header>

      <main id="main-content" className="pagina-container">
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
      </main>
    </div>
  );
}

export function RotasApp() {
  return (
    <Routes>
      <Route path="/" element={<PaginaInicialExemplo />} />
      <Route path="*" element={<PaginaInicialExemplo />} />
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <RotasApp />
    </BrowserRouter>
  );
}
