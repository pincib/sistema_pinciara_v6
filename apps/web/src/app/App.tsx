import type { AcaoPermissaoSistema } from "@pinciara/shared";
import { Moon, Sun } from "lucide-react";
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
import { VitrineDesignPage } from "../design/VitrineDesignPage.js";
import { LoginPage } from "../nucleo/LoginPage.js";
import { TrocarSenhaPage } from "../nucleo/TrocarSenhaPage.js";
import type { ItemMigalha } from "../shell/Migalhas.js";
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
        explicacao={`Seu perfil não possui permissão de ${acao} em ${modulo}.`}
      />
    );
  }
  return <>{children}</>;
}

function calcularMigalhas(pathname: string): ItemMigalha[] {
  if (pathname === "/" || pathname === "") {
    return [{ texto: "Início" }];
  }
  if (pathname.startsWith("/admin")) {
    return [{ texto: "Início", para: "/" }, { texto: "Administração" }];
  }
  if (pathname.startsWith("/cadastros/imoveis")) {
    return [
      { texto: "Início", para: "/" },
      { texto: "Imóveis", para: "/cadastros/imoveis" },
      ...(pathname.endsWith("/novo")
        ? [{ texto: "Novo imóvel" }]
        : pathname !== "/cadastros/imoveis"
          ? [{ texto: "Ficha" }]
          : []),
    ];
  }
  if (pathname.startsWith("/cadastros/pessoas")) {
    return [
      { texto: "Início", para: "/" },
      { texto: "Pessoas", para: "/cadastros/pessoas" },
      ...(pathname.endsWith("/nova")
        ? [{ texto: "Nova pessoa" }]
        : pathname !== "/cadastros/pessoas"
          ? [{ texto: "Ficha" }]
          : []),
    ];
  }
  if (pathname.startsWith("/cadastros/edificios")) {
    return [{ texto: "Início", para: "/" }, { texto: "Edifícios" }];
  }
  if (pathname.startsWith("/cadastros/pendentes")) {
    return [{ texto: "Início", para: "/" }, { texto: "Pendentes" }];
  }
  if (pathname.startsWith("/cadastros/importacao")) {
    return [{ texto: "Início", para: "/" }, { texto: "Importação CSV" }];
  }
  if (pathname.startsWith("/cadastros/placas")) {
    return [{ texto: "Início", para: "/" }, { texto: "Placas" }];
  }
  if (pathname.startsWith("/contratos")) {
    return [
      { texto: "Início", para: "/" },
      { texto: "Contratos", para: "/contratos" },
      ...(pathname.endsWith("/novo")
        ? [{ texto: "Novo contrato" }]
        : pathname !== "/contratos"
          ? [{ texto: "Ficha" }]
          : []),
    ];
  }
  if (pathname.startsWith("/financeiro")) {
    return [{ texto: "Início", para: "/" }, { texto: "Financeiro" }];
  }
  if (pathname.startsWith("/conciliacao")) {
    return [
      { texto: "Início", para: "/" },
      { texto: "Financeiro", para: "/financeiro" },
      { texto: "Conciliação bancária" },
    ];
  }
  if (pathname.startsWith("/integracoes")) {
    return [
      { texto: "Início", para: "/" },
      { texto: "Administração", para: "/admin" },
      { texto: "Integrações" },
    ];
  }
  if (pathname.startsWith("/comercial")) {
    return [
      { texto: "Início", para: "/" },
      { texto: "Comercial", para: "/comercial" },
      ...(pathname !== "/comercial" ? [{ texto: "Ficha do lead" }] : []),
    ];
  }
  if (pathname.startsWith("/operacoes")) {
    return [{ texto: "Início", para: "/" }, { texto: "Operações" }];
  }
  if (pathname.startsWith("/produtividade")) {
    return [{ texto: "Início", para: "/" }, { texto: "Produtividade" }];
  }
  if (pathname.startsWith("/negocios")) {
    return [
      { texto: "Início", para: "/" },
      { texto: "Negócios", para: "/negocios" },
      ...(pathname !== "/negocios" ? [{ texto: "Proprietário" }] : []),
    ];
  }
  if (pathname.startsWith("/dashboards")) {
    return [{ texto: "Início", para: "/" }, { texto: "Dashboards" }];
  }
  if (pathname.startsWith("/ajuda")) {
    return [{ texto: "Início", para: "/" }, { texto: "Ajuda" }];
  }
  if (pathname.startsWith("/avisos")) {
    return [{ texto: "Início", para: "/" }, { texto: "Avisos" }];
  }
  return [{ texto: "Início", para: "/" }, { texto: pathname.slice(1) }];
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
                titulo="Tela em implantação"
                descricao="Este módulo está preparado no shell e será liberado nas próximas etapas."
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
