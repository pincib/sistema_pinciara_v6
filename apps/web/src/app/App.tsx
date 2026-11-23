import type { AcaoPermissaoSistema } from "@pinciara/shared";
import { Moon, Sun } from "lucide-react";
import { MotionConfig } from "motion/react";
import { lazy, type ReactNode, Suspense, useEffect, useRef, useState } from "react";
import { BrowserRouter, Link, Route, Routes, useLocation, useNavigate } from "react-router";
import {
  moduloAtivoSessao,
  obterSessao,
  type RespostaSessao,
  registrarHandlerNaoAutenticado,
  temPermissaoSessao,
} from "../api/cliente.js";
import { EstadoTela, FaixaDesligado, ProvedorToast } from "../design/index.js";
import { useTema } from "../design/tema.js";
const VitrineDesignPage = lazy(() =>
  import("../design/VitrineDesignPage.js").then((m) => ({ default: m.VitrineDesignPage })),
);
import { LoginPage } from "../nucleo/LoginPage.js";
import { TrocarSenhaPage } from "../nucleo/TrocarSenhaPage.js";
import { calcularMigalhas } from "../shell/migalhasRota.js";
import { ShellApp } from "../shell/ShellApp.js";

const AdminPage = lazy(() =>
  import("../nucleo/AdminPage.js").then((m) => ({ default: m.AdminPage })),
);
const EdificiosPage = lazy(() =>
  import("../cadastros/EdificiosPage.js").then((m) => ({ default: m.EdificiosPage })),
);
const ImoveisListPage = lazy(() =>
  import("../cadastros/ImoveisListPage.js").then((m) => ({ default: m.ImoveisListPage })),
);
const ImovelFichaPage = lazy(() =>
  import("../cadastros/ImovelFichaPage.js").then((m) => ({ default: m.ImovelFichaPage })),
);
const ImovelFormPage = lazy(() =>
  import("../cadastros/ImovelFormPage.js").then((m) => ({ default: m.ImovelFormPage })),
);
const ImportacaoPage = lazy(() =>
  import("../cadastros/ImportacaoPage.js").then((m) => ({ default: m.ImportacaoPage })),
);
const PendentesPage = lazy(() =>
  import("../cadastros/PendentesPage.js").then((m) => ({ default: m.PendentesPage })),
);
const PessoaFichaPage = lazy(() =>
  import("../cadastros/PessoaFichaPage.js").then((m) => ({ default: m.PessoaFichaPage })),
);
const PessoasListPage = lazy(() =>
  import("../cadastros/PessoasListPage.js").then((m) => ({ default: m.PessoasListPage })),
);
const PlacasPage = lazy(() =>
  import("../placas/PlacasPage.js").then((m) => ({ default: m.PlacasPage })),
);
const ContratosListPage = lazy(() =>
  import("../contratos/ContratosListPage.js").then((m) => ({ default: m.ContratosListPage })),
);
const ContratoFormPage = lazy(() =>
  import("../contratos/ContratoFormPage.js").then((m) => ({ default: m.ContratoFormPage })),
);
const ContratoFichaPage = lazy(() =>
  import("../contratos/ContratoFichaPage.js").then((m) => ({ default: m.ContratoFichaPage })),
);
const FinanceiroPage = lazy(() =>
  import("../financeiro/FinanceiroPage.js").then((m) => ({ default: m.FinanceiroPage })),
);
const ConciliacaoPage = lazy(() =>
  import("../conciliacao/ConciliacaoPage.js").then((m) => ({ default: m.ConciliacaoPage })),
);
const IntegracoesPage = lazy(() =>
  import("../integracoes/IntegracoesPage.js").then((m) => ({ default: m.IntegracoesPage })),
);
const ComercialPage = lazy(() =>
  import("../comercial/ComercialPage.js").then((m) => ({ default: m.ComercialPage })),
);
const LeadFichaPage = lazy(() =>
  import("../comercial/LeadFichaPage.js").then((m) => ({ default: m.LeadFichaPage })),
);
const OperacoesPage = lazy(() =>
  import("../operacoes/OperacoesPage.js").then((m) => ({ default: m.OperacoesPage })),
);
const ProdutividadePage = lazy(() =>
  import("../produtividade/ProdutividadePage.js").then((m) => ({
    default: m.ProdutividadePage,
  })),
);
const NegociosPage = lazy(() =>
  import("../negocios/NegociosPage.js").then((m) => ({ default: m.NegociosPage })),
);
const ProprietarioNegociosPage = lazy(() =>
  import("../negocios/ProprietarioNegociosPainel.js").then((m) => ({
    default: m.ProprietarioNegociosPage,
  })),
);
const InicioPage = lazy(() =>
  import("../dashboards/InicioPage.js").then((m) => ({ default: m.InicioPage })),
);
const DashboardsPage = lazy(() =>
  import("../dashboards/DashboardsPage.js").then((m) => ({ default: m.DashboardsPage })),
);
const AjudaPage = lazy(() =>
  import("../ajuda-avisos/AjudaPage.js").then((m) => ({ default: m.AjudaPage })),
);
const AvisosPage = lazy(() =>
  import("../ajuda-avisos/AvisosPage.js").then((m) => ({ default: m.AvisosPage })),
);

function MolduraSimples({ children }: { children: ReactNode }) {
  const { efetivo, alternar } = useTema();
  const ehEscuro = efetivo === "dark";

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Ir para o conteúdo
      </a>

      <header className="topbar">
        <div className="linha">
          <Link className="topbar-marca" to="/">
            Plataforma Pinciara v6
          </Link>
          <nav aria-label="Navegação rápida">
            <Link className="btn-nav" to="/design">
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

function GuardaRota({
  sessao,
  modulo,
  acao = "ler",
  children,
}: {
  sessao: RespostaSessao;
  modulo: string;
  acao?: AcaoPermissaoSistema;
  children: ReactNode;
}) {
  if (!moduloAtivoSessao(sessao, modulo)) {
    return (
      <FaixaDesligado
        titulo={`Módulo ${modulo} desligado`}
        motivo="Ative o módulo na administração para acessar esta funcionalidade."
      />
    );
  }
  if (!temPermissaoSessao(sessao, modulo, acao)) {
    return (
      <EstadoTela
        estado="sem_permissao"
        titulo="Permissão insuficiente"
        explicacao={`Perfil sem permissão de ${acao} em ${modulo}.`}
      />
    );
  }
  return <>{children}</>;
}

function NucleoRotas({ sessaoInicial }: { sessaoInicial?: RespostaSessao | undefined }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [sessao, setSessao] = useState<RespostaSessao | null>(sessaoInicial ?? null);
  const verificouSessaoRef = useRef(sessaoInicial !== undefined);

  useEffect(() => {
    registrarHandlerNaoAutenticado(() => {
      setSessao(null);
      navigate("/login", { replace: true });
    });
    return () => {
      registrarHandlerNaoAutenticado(null);
    };
  }, [navigate]);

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
            Navegação desktop
          </h1>
          <p className="texto-apoio">
            Prévia da barra superior com menu por permissão, busca rápida e avisos.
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
      <Suspense fallback={<EstadoTela estado="carregando" titulo="Carregando módulo..." />}>
        <Routes>
          <Route path="/" element={<InicioPage sessao={sessao} />} />
          <Route
            path="/dashboards"
            element={
              moduloAtivoSessao(sessao, "indicadores") ? (
                <DashboardsPage sessao={sessao} />
              ) : (
                <FaixaDesligado
                  titulo="Módulo indicadores desligado"
                  motivo="Ative o módulo na administração para acessar esta funcionalidade."
                />
              )
            }
          />
          <Route path="/admin" element={<AdminPage sessao={sessao} />} />
          <Route
            path="/cadastros/imoveis"
            element={
              <GuardaRota sessao={sessao} modulo="cadastros">
                <ImoveisListPage sessao={sessao} />
              </GuardaRota>
            }
          />
          <Route
            path="/cadastros/imoveis/novo"
            element={
              <GuardaRota sessao={sessao} modulo="cadastros" acao="escrever">
                <ImovelFormPage />
              </GuardaRota>
            }
          />
          <Route
            path="/cadastros/imoveis/:id/editar"
            element={
              <GuardaRota sessao={sessao} modulo="cadastros" acao="escrever">
                <ImovelFormPage />
              </GuardaRota>
            }
          />
          <Route
            path="/cadastros/imoveis/:id"
            element={
              <GuardaRota sessao={sessao} modulo="cadastros">
                <ImovelFichaPage sessao={sessao} />
              </GuardaRota>
            }
          />
          <Route
            path="/cadastros/pessoas"
            element={
              <GuardaRota sessao={sessao} modulo="cadastros">
                <PessoasListPage sessao={sessao} />
              </GuardaRota>
            }
          />
          <Route
            path="/cadastros/pessoas/nova"
            element={
              <GuardaRota sessao={sessao} modulo="cadastros" acao="escrever">
                <PessoaFichaPage sessao={sessao} />
              </GuardaRota>
            }
          />
          <Route
            path="/cadastros/pessoas/:id"
            element={
              <GuardaRota sessao={sessao} modulo="cadastros">
                <PessoaFichaPage sessao={sessao} />
              </GuardaRota>
            }
          />
          <Route
            path="/cadastros/edificios"
            element={
              <GuardaRota sessao={sessao} modulo="cadastros">
                <EdificiosPage sessao={sessao} />
              </GuardaRota>
            }
          />
          <Route
            path="/cadastros/placas"
            element={
              <GuardaRota sessao={sessao} modulo="placas">
                <PlacasPage sessao={sessao} />
              </GuardaRota>
            }
          />
          <Route
            path="/cadastros/pendentes"
            element={
              <GuardaRota sessao={sessao} modulo="cadastros">
                <PendentesPage sessao={sessao} />
              </GuardaRota>
            }
          />
          <Route
            path="/cadastros/importacao"
            element={
              <GuardaRota sessao={sessao} modulo="cadastros" acao="escrever">
                <ImportacaoPage sessao={sessao} />
              </GuardaRota>
            }
          />
          <Route
            path="/contratos"
            element={
              <GuardaRota sessao={sessao} modulo="contratos">
                <ContratosListPage sessao={sessao} />
              </GuardaRota>
            }
          />
          <Route
            path="/contratos/novo"
            element={
              <GuardaRota sessao={sessao} modulo="contratos" acao="escrever">
                <ContratoFormPage />
              </GuardaRota>
            }
          />
          <Route
            path="/contratos/:id"
            element={
              <GuardaRota sessao={sessao} modulo="contratos">
                <ContratoFichaPage sessao={sessao} />
              </GuardaRota>
            }
          />
          <Route
            path="/financeiro"
            element={
              <GuardaRota sessao={sessao} modulo="financeiro">
                <FinanceiroPage sessao={sessao} />
              </GuardaRota>
            }
          />
          <Route
            path="/conciliacao"
            element={
              <GuardaRota sessao={sessao} modulo="conciliacao">
                <ConciliacaoPage sessao={sessao} />
              </GuardaRota>
            }
          />
          <Route
            path="/integracoes"
            element={
              <GuardaRota sessao={sessao} modulo="integracoes" acao="gerenciar">
                <IntegracoesPage sessao={sessao} />
              </GuardaRota>
            }
          />
          <Route
            path="/comercial"
            element={
              <GuardaRota sessao={sessao} modulo="comercial">
                <ComercialPage sessao={sessao} />
              </GuardaRota>
            }
          />
          <Route
            path="/comercial/leads/:id"
            element={
              <GuardaRota sessao={sessao} modulo="comercial">
                <LeadFichaPage sessao={sessao} />
              </GuardaRota>
            }
          />
          <Route
            path="/operacoes"
            element={
              <GuardaRota sessao={sessao} modulo="operacoes">
                <OperacoesPage sessao={sessao} />
              </GuardaRota>
            }
          />
          <Route
            path="/produtividade"
            element={
              <GuardaRota sessao={sessao} modulo="produtividade">
                <ProdutividadePage sessao={sessao} />
              </GuardaRota>
            }
          />
          <Route
            path="/negocios"
            element={
              <GuardaRota sessao={sessao} modulo="negocios">
                <NegociosPage sessao={sessao} />
              </GuardaRota>
            }
          />
          <Route
            path="/negocios/proprietarios/:id"
            element={
              <GuardaRota sessao={sessao} modulo="negocios">
                <ProprietarioNegociosPage sessao={sessao} />
              </GuardaRota>
            }
          />
          <Route
            path="/ajuda"
            element={
              moduloAtivoSessao(sessao, "ajuda") ? (
                <AjudaPage />
              ) : (
                <FaixaDesligado
                  titulo="Módulo ajuda desligado"
                  motivo="Ative o módulo na administração para acessar o guia."
                />
              )
            }
          />
          <Route
            path="/avisos"
            element={
              moduloAtivoSessao(sessao, "avisos") ? (
                <AvisosPage />
              ) : (
                <FaixaDesligado
                  titulo="Módulo avisos desligado"
                  motivo="Ative o módulo na administração para consultar os avisos."
                />
              )
            }
          />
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
                titulo="Página não encontrada"
                descricao="O endereço acessado não corresponde a uma tela do sistema."
              />
            }
          />
        </Routes>
      </Suspense>
    </ShellApp>
  );
}

export function RotasApp({ sessaoInicial }: { sessaoInicial?: RespostaSessao | undefined } = {}) {
  return (
    <MotionConfig reducedMotion="user">
      <ProvedorToast>
        <NucleoRotas sessaoInicial={sessaoInicial} />
      </ProvedorToast>
    </MotionConfig>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <RotasApp />
    </BrowserRouter>
  );
}
