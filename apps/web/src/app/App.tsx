import { formatarReais } from "@pinciara/shared";
import { CheckCircle2, Moon, Sun } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { BrowserRouter, Link, Route, Routes, useLocation, useNavigate } from "react-router";
import { obterSessao, type RespostaSessao } from "../api/cliente.js";
import { EstadoTela, ProvedorToast } from "../design/index.js";
import { useTema } from "../design/tema.js";
import { VitrineDesignPage } from "../design/VitrineDesignPage.js";
import { AdminPage } from "../nucleo/AdminPage.js";
import { LoginPage } from "../nucleo/LoginPage.js";
import { TrocarSenhaPage } from "../nucleo/TrocarSenhaPage.js";
import type { ItemMigalha } from "../shell/Migalhas.js";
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

function PaginaInicio({ sessao }: { sessao: RespostaSessao }) {
  return (
    <section className="cartao" aria-labelledby="titulo-inicio">
      <h1 id="titulo-inicio" className="titulo-pagina">
        Bem-vindo, {sessao.usuario.nome}
      </h1>
      <p className="texto-apoio">
        Plataforma Pinciara v6 autenticada (perfil: {sessao.usuario.perfil}). Exemplo monetário:{" "}
        <span className="num">{formatarReais(150000n)}</span>.
      </p>
      <div className="selo-ok">
        <CheckCircle2 size={16} aria-hidden="true" />
        <span>Sessão ativa</span>
      </div>
    </section>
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

function calcularMigalhas(pathname: string): ItemMigalha[] {
  if (pathname === "/" || pathname === "") {
    return [{ texto: "Início" }];
  }
  if (pathname.startsWith("/admin")) {
    return [{ texto: "Início", para: "/" }, { texto: "Administração" }];
  }
  return [{ texto: "Início", para: "/" }, { texto: pathname.slice(1) }];
}

function NucleoRotas({ sessaoInicial }: { sessaoInicial?: RespostaSessao | undefined }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [sessao, setSessao] = useState<RespostaSessao | null>(sessaoInicial ?? null);
  const verificouSessaoRef = useRef(sessaoInicial !== undefined);

  useEffect(() => {
    if (verificouSessaoRef.current || location.pathname.startsWith("/design")) {
      return;
    }
    verificouSessaoRef.current = true;
    let ativo = true;
    obterSessao()
      .then((dados) => {
        if (ativo) {
          setSessao(dados);
        }
      })
      .catch(() => {
        if (ativo) {
          setSessao((atual) => atual);
        }
      });
    return () => {
      ativo = false;
    };
  }, [location.pathname]);

  if (location.pathname === "/design") {
    return (
      <MolduraSimples>
        <VitrineDesignPage />
      </MolduraSimples>
    );
  }

  if (location.pathname === "/design/shell") {
    return (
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
    );
  }

  if (!sessao) {
    return (
      <LoginPage
        onAutenticado={(nova) => {
          setSessao(nova);
          if (nova.usuario.trocar_senha) {
            navigate("/trocar-senha", { replace: true });
          } else {
            navigate("/", { replace: true });
          }
        }}
      />
    );
  }

  if (sessao.usuario.trocar_senha) {
    return (
      <TrocarSenhaPage
        sessao={sessao}
        onConcluido={() => {
          setSessao((atual) =>
            atual ? { ...atual, usuario: { ...atual.usuario, trocar_senha: false } } : atual,
          );
          navigate("/", { replace: true });
        }}
        onLogout={() => {
          setSessao(null);
          navigate("/login", { replace: true });
        }}
      />
    );
  }

  return (
    <ShellApp
      sessao={sessao}
      migalhas={calcularMigalhas(location.pathname)}
      onLogout={() => {
        setSessao(null);
        navigate("/login", { replace: true });
      }}
    >
      <Routes>
        <Route path="/" element={<PaginaInicio sessao={sessao} />} />
        <Route path="/admin" element={<AdminPage sessao={sessao} />} />
        <Route
          path="/trocar-senha"
          element={
            <TrocarSenhaPage
              sessao={sessao}
              ocultarCabecalho
              onConcluido={() => navigate("/", { replace: true })}
              onLogout={() => {
                setSessao(null);
                navigate("/login", { replace: true });
              }}
            />
          }
        />
        <Route
          path="*"
          element={
            <EstadoTela
              estado="vazio"
              titulo="Tela em implantação"
              descricao="Este módulo está preparado no shell e será liberado nas próximas etapas."
            />
          }
        />
      </Routes>
    </ShellApp>
  );
}

export function RotasApp({ sessaoInicial }: { sessaoInicial?: RespostaSessao | undefined } = {}) {
  return (
    <ProvedorToast>
      <NucleoRotas sessaoInicial={sessaoInicial} />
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
