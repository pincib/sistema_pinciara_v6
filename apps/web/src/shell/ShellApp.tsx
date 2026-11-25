import {
  Briefcase,
  ChevronDown,
  FileText,
  FolderOpen,
  House,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  LogOut,
  type LucideIcon,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sun,
  TrendingUp,
  Wallet,
  Wrench,
} from "lucide-react";
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useLocation } from "react-router";
import { fazerLogout, type RespostaSessao } from "../api/cliente.js";
import { Drawer } from "../design/index.js";
import { useTema } from "../design/tema.js";
import { BuscaGlobalDialog } from "./BuscaGlobalDialog.js";
import { type ItemMigalha, Migalhas } from "./Migalhas.js";
import { filtrarItensMenu, rotaCorrespondeItem } from "./navegacao.js";
import { SinoAvisos } from "./SinoAvisos.js";

export interface ShellAppProps {
  sessao: RespostaSessao;
  migalhas?: ItemMigalha[];
  onLogout?: () => void;
  children: ReactNode;
}

const CHAVE_SIDEBAR = "pinciara:sidebar-recolhida";

const ICONES: Record<string, LucideIcon> = {
  inicio: House,
  cadastros: FolderOpen,
  comercial: Briefcase,
  contratos: FileText,
  financeiro: Wallet,
  operacoes: Wrench,
  produtividade: ListChecks,
  negocios: TrendingUp,
  dashboards: LayoutDashboard,
  admin: Settings,
  ajuda: LifeBuoy,
};

function lerSidebarRecolhida(): boolean {
  try {
    return window.localStorage.getItem(CHAVE_SIDEBAR) === "1";
  } catch {
    return false;
  }
}

export function ShellApp({ sessao, migalhas = [], onLogout, children }: ShellAppProps) {
  const { efetivo, alternar } = useTema();
  const ehEscuro = efetivo === "dark";
  const location = useLocation();

  const [buscaAberta, setBuscaAberta] = useState(false);
  const [menuMobileAberto, setMenuMobileAberto] = useState(false);
  const [recolhida, setRecolhida] = useState(lerSidebarRecolhida);
  const [submenuAberto, setSubmenuAberto] = useState<string | null>(null);
  const [flyout, setFlyout] = useState<CSSProperties>({});
  const [indiceAtivo, setIndiceAtivo] = useState(0);

  const navRef = useRef<HTMLElement>(null);
  const itensNivel1Ref = useRef<Array<HTMLElement | null>>([]);
  const subitensRef = useRef<Array<HTMLAnchorElement | null>>([]);
  const focarSubitem = useRef(false);

  const itensVisiveis = useMemo(() => filtrarItensMenu(sessao), [sessao]);

  function alternarSidebar(): void {
    setSubmenuAberto(null);
    setRecolhida((atual) => {
      const proxima = !atual;
      try {
        window.localStorage.setItem(CHAVE_SIDEBAR, proxima ? "1" : "0");
      } catch {
        // Armazenamento bloqueado: o estado vale só na sessão atual.
      }
      return proxima;
    });
  }

  useEffect(() => {
    const aoPressionarGlobal = (evento: KeyboardEvent | globalThis.KeyboardEvent) => {
      if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === "k") {
        evento.preventDefault();
        setBuscaAberta(true);
      }
    };
    document.addEventListener("keydown", aoPressionarGlobal);
    return () => document.removeEventListener("keydown", aoPressionarGlobal);
  }, []);

  useEffect(() => {
    if (!submenuAberto) {
      return;
    }
    if (focarSubitem.current) {
      focarSubitem.current = false;
      subitensRef.current[0]?.focus();
    }
    if (!recolhida) {
      return;
    }
    const aoClicarFora = (evento: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(evento.target as Node)) {
        setSubmenuAberto(null);
      }
    };
    document.addEventListener("mousedown", aoClicarFora);
    return () => document.removeEventListener("mousedown", aoClicarFora);
  }, [submenuAberto, recolhida]);

  function focarItemNivel1(novoIndice: number): void {
    const total = itensVisiveis.length;
    if (total === 0) {
      return;
    }
    const normalizado = ((novoIndice % total) + total) % total;
    setIndiceAtivo(normalizado);
    itensNivel1Ref.current[normalizado]?.focus();
  }

  function abrirSubmenu(idMenu: string, indice: number, focar: boolean): void {
    subitensRef.current = [];
    focarSubitem.current = focar;
    const rect = itensNivel1Ref.current[indice]?.getBoundingClientRect();
    if (rect) {
      setFlyout({ top: rect.top, left: rect.right + 8 });
    }
    setSubmenuAberto(idMenu);
  }

  function aoTeclarItemNivel1(
    evento: KeyboardEvent<HTMLElement>,
    indice: number,
    idMenu: string,
    temSubmenu: boolean,
  ): void {
    const alvos: Record<string, number> = {
      ArrowDown: indice + 1,
      ArrowUp: indice - 1,
      Home: 0,
      End: itensVisiveis.length - 1,
    };
    const destino = alvos[evento.key];
    if (destino !== undefined) {
      evento.preventDefault();
      setSubmenuAberto(null);
      focarItemNivel1(destino);
      return;
    }
    if (temSubmenu && ["ArrowRight", "Enter", " "].includes(evento.key)) {
      evento.preventDefault();
      if (submenuAberto === idMenu && evento.key !== "ArrowRight") {
        setSubmenuAberto(null);
      } else {
        abrirSubmenu(idMenu, indice, true);
      }
      return;
    }
    if (evento.key === "Escape") {
      setSubmenuAberto(null);
    }
  }

  function aoTeclarSubitem(
    evento: KeyboardEvent<HTMLAnchorElement>,
    indiceSub: number,
    totalSub: number,
    indicePai: number,
  ): void {
    const alvos: Record<string, number> = {
      ArrowDown: (indiceSub + 1) % totalSub,
      ArrowUp: (indiceSub - 1 + totalSub) % totalSub,
      Home: 0,
      End: totalSub - 1,
    };
    const destino = alvos[evento.key];
    if (destino !== undefined) {
      evento.preventDefault();
      subitensRef.current[destino]?.focus();
      return;
    }
    if (evento.key === "Escape" || evento.key === "ArrowLeft") {
      evento.preventDefault();
      evento.stopPropagation();
      setSubmenuAberto(null);
      focarItemNivel1(indicePai);
    }
  }

  async function aoSair(): Promise<void> {
    try {
      await fazerLogout();
    } finally {
      onLogout?.();
    }
  }

  return (
    <div className="app-shell" data-sidebar={recolhida ? "recolhida" : "expandida"}>
      <a className="skip-link" href="#main-content">
        Ir para o conteúdo
      </a>

      <aside className="sidebar">
        <div className="sidebar-topo">
          <Link className="sidebar-marca" to="/">
            <span className="sidebar-marca-sigla" aria-hidden="true">
              P
            </span>
            <span className="sidebar-rotulo" title="Plataforma Pinciara v6">
              Pinciara v6
            </span>
          </Link>
          <button
            type="button"
            className="sidebar-toggle"
            aria-expanded={!recolhida}
            aria-controls="sidebar-nav"
            aria-label={recolhida ? "Expandir menu lateral" : "Recolher menu lateral"}
            onClick={alternarSidebar}
          >
            {recolhida ? (
              <PanelLeftOpen size={18} aria-hidden="true" />
            ) : (
              <PanelLeftClose size={18} aria-hidden="true" />
            )}
          </button>
        </div>

        <nav ref={navRef} id="sidebar-nav" className="sidebar-nav" aria-label="Navegação principal">
          <div
            role="menubar"
            aria-orientation="vertical"
            aria-label="Módulos"
            className="sidebar-lista"
          >
            {itensVisiveis.map((item, indice) => {
              const ativo = rotaCorrespondeItem(location.pathname, item);
              const Icone = ICONES[item.id] ?? FolderOpen;
              const conteudo = (
                <>
                  <Icone size={18} aria-hidden="true" className="sidebar-icone" />
                  <span className="sidebar-rotulo">{item.rotulo}</span>
                </>
              );
              const comum = {
                ref: (el: HTMLElement | null) => {
                  itensNivel1Ref.current[indice] = el;
                },
                role: "menuitem",
                tabIndex: indice === indiceAtivo ? 0 : -1,
                className: "sidebar-link",
                "aria-current": ativo ? ("page" as const) : undefined,
                "aria-label": recolhida ? item.rotulo : undefined,
              };

              if (item.subitens && item.subitens.length > 0) {
                const subitens = item.subitens;
                const aberto = submenuAberto === item.id;
                return (
                  <div
                    key={item.id}
                    role="none"
                    className="sidebar-item"
                    data-tooltip={recolhida && !aberto ? item.rotulo : undefined}
                  >
                    <button
                      {...comum}
                      type="button"
                      aria-haspopup="menu"
                      aria-expanded={aberto}
                      onClick={() =>
                        aberto ? setSubmenuAberto(null) : abrirSubmenu(item.id, indice, false)
                      }
                      onKeyDown={(e) => aoTeclarItemNivel1(e, indice, item.id, true)}
                    >
                      {conteudo}
                      <ChevronDown size={14} aria-hidden="true" className="sidebar-seta" />
                    </button>

                    {aberto ? (
                      <div
                        role="menu"
                        aria-label={item.rotulo}
                        className="sidebar-submenu"
                        style={recolhida ? flyout : undefined}
                      >
                        {subitens.map((sub, subIdx) => (
                          <div key={sub.id} role="none">
                            <Link
                              ref={(el) => {
                                subitensRef.current[subIdx] = el;
                              }}
                              role="menuitem"
                              className="shell-submenu-item"
                              to={sub.para}
                              aria-current={location.pathname === sub.para ? "page" : undefined}
                              onClick={() => setSubmenuAberto(null)}
                              onKeyDown={(e) => aoTeclarSubitem(e, subIdx, subitens.length, indice)}
                            >
                              {sub.rotulo}
                            </Link>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              }

              return (
                <div
                  key={item.id}
                  role="none"
                  className="sidebar-item"
                  data-tooltip={recolhida ? item.rotulo : undefined}
                >
                  <Link
                    {...comum}
                    to={item.para ?? "/"}
                    onClick={() => setSubmenuAberto(null)}
                    onKeyDown={(e) => aoTeclarItemNivel1(e, indice, item.id, false)}
                  >
                    {conteudo}
                  </Link>
                </div>
              );
            })}
          </div>
        </nav>
      </aside>

      <div className="app-col">
        <header className="topbar">
          <div className="shell-topbar-esquerda">
            <button
              type="button"
              className="btn-nav shell-btn-menu-mobile"
              aria-label="Abrir menu de navegação"
              aria-expanded={menuMobileAberto}
              aria-controls="menu-movel"
              onClick={() => setMenuMobileAberto(true)}
            >
              <Menu size={18} aria-hidden="true" />
            </button>
            <button type="button" className="shell-busca-btn" onClick={() => setBuscaAberta(true)}>
              <Search size={16} aria-hidden="true" />
              <span className="sr-only">Buscar</span>
              <span className="shell-texto-desktop" aria-hidden="true">
                Buscar
              </span>
              <kbd className="shell-kbd">Ctrl+K</kbd>
            </button>
          </div>

          <div className="shell-topbar-controles">
            <SinoAvisos />

            <button
              type="button"
              className="btn-nav"
              onClick={alternar}
              aria-pressed={ehEscuro}
              aria-label="Tema escuro"
            >
              {ehEscuro ? (
                <Sun size={16} aria-hidden="true" />
              ) : (
                <Moon size={16} aria-hidden="true" />
              )}
            </button>

            <span className="shell-usuario">{sessao.usuario.nome}</span>

            <button
              type="button"
              className="btn-nav"
              aria-label="Sair da conta"
              onClick={() => void aoSair()}
            >
              <LogOut size={16} aria-hidden="true" />
              <span className="shell-texto-desktop">Sair</span>
            </button>
          </div>
        </header>

        <Drawer
          aberto={menuMobileAberto}
          titulo="Navegação"
          onFechar={() => setMenuMobileAberto(false)}
        >
          <nav id="menu-movel" aria-label="Navegação móvel" className="pilha-sm">
            {itensVisiveis.map((item) =>
              item.subitens && item.subitens.length > 0 ? (
                <div key={item.id} className="pilha-sm">
                  <strong className="shell-grupo-rotulo">{item.rotulo}</strong>
                  {item.subitens.map((sub) => (
                    <Link
                      key={sub.para}
                      to={sub.para}
                      className="shell-submenu-item"
                      onClick={() => setMenuMobileAberto(false)}
                    >
                      {sub.rotulo}
                    </Link>
                  ))}
                </div>
              ) : (
                <Link
                  key={item.id}
                  to={item.para ?? "/"}
                  className="shell-submenu-item"
                  onClick={() => setMenuMobileAberto(false)}
                >
                  {item.rotulo}
                </Link>
              ),
            )}
          </nav>
        </Drawer>

        <main id="main-content" className="pagina-container">
          <Migalhas itens={migalhas} />
          {children}
        </main>
      </div>

      <BuscaGlobalDialog aberto={buscaAberta} aoFechar={() => setBuscaAberta(false)} />
    </div>
  );
}
