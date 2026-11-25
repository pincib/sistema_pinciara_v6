import { ChevronDown, LogOut, Menu, Moon, MoreHorizontal, Search, Sun } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { fazerLogout, type RespostaSessao } from "../api/cliente.js";
import { Drawer } from "../design/index.js";
import { useTema } from "../design/tema.js";
import { BuscaGlobalDialog } from "./BuscaGlobalDialog.js";
import { type ItemMigalha, Migalhas } from "./Migalhas.js";
import {
  filtrarItensMenu,
  type ItemMenuShell,
  particionarMenuOverflow,
  rotaCorrespondeItem,
} from "./navegacao.js";
import { SinoAvisos } from "./SinoAvisos.js";

export interface ShellAppProps {
  sessao: RespostaSessao;
  migalhas?: ItemMigalha[];
  maxItensDiretos?: number;
  onLogout?: () => void;
  children: ReactNode;
}

const MAX_ITENS_PADRAO = 9;

export function ShellApp({
  sessao,
  migalhas = [],
  maxItensDiretos,
  onLogout,
  children,
}: ShellAppProps) {
  const { efetivo, alternar } = useTema();
  const ehEscuro = efetivo === "dark";
  const location = useLocation();

  const [buscaAberta, setBuscaAberta] = useState(false);
  const [menuMobileAberto, setMenuMobileAberto] = useState(false);
  const [submenuAberto, setSubmenuAberto] = useState<string | null>(null);
  const [indiceAtivo, setIndiceAtivo] = useState(0);
  const [limiteResponsivo, setLimiteResponsivo] = useState(MAX_ITENS_PADRAO);

  const navRef = useRef<HTMLElement>(null);
  const itensNivel1Ref = useRef<Array<HTMLElement | null>>([]);
  const subitensRef = useRef<Array<HTMLAnchorElement | null>>([]);

  const itensVisiveis = useMemo(() => filtrarItensMenu(sessao), [sessao]);
  const limiteEfetivo = maxItensDiretos ?? limiteResponsivo;
  const { diretos, excedentes } = useMemo(
    () => particionarMenuOverflow(itensVisiveis, limiteEfetivo),
    [itensVisiveis, limiteEfetivo],
  );

  const itensBarra: Array<{ id: string; item?: ItemMenuShell; ehMais?: boolean }> = useMemo(() => {
    const lista: Array<{ id: string; item?: ItemMenuShell; ehMais?: boolean }> = diretos.map(
      (item) => ({ id: item.id, item }),
    );
    if (excedentes.length > 0) {
      lista.push({ id: "mais", ehMais: true });
    }
    return lista;
  }, [diretos, excedentes]);

  useEffect(() => {
    if (maxItensDiretos !== undefined) {
      return;
    }
    const atualizarLimite = () => {
      const largura = navRef.current?.clientWidth ?? 0;
      if (largura > 0) {
        const calculado = Math.floor(largura / 108);
        setLimiteResponsivo(Math.max(5, Math.min(11, calculado)));
      }
    };
    atualizarLimite();
    if (typeof ResizeObserver === "undefined" || !navRef.current) {
      return;
    }
    const observer = new ResizeObserver(atualizarLimite);
    observer.observe(navRef.current);
    return () => observer.disconnect();
  }, [maxItensDiretos]);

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
    subitensRef.current[0]?.focus();
    const aoClicarFora = (evento: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(evento.target as Node)) {
        setSubmenuAberto(null);
      }
    };
    document.addEventListener("mousedown", aoClicarFora);
    return () => document.removeEventListener("mousedown", aoClicarFora);
  }, [submenuAberto]);

  function focarItemNivel1(novoIndice: number): void {
    const total = itensBarra.length;
    if (total === 0) {
      return;
    }
    const normalizado = ((novoIndice % total) + total) % total;
    setIndiceAtivo(normalizado);
    itensNivel1Ref.current[normalizado]?.focus();
  }

  function abrirSubmenuEFocar(idMenu: string): void {
    subitensRef.current = [];
    setSubmenuAberto(idMenu);
  }

  function aoTeclarItemNivel1(
    evento: KeyboardEvent<HTMLElement>,
    indice: number,
    idMenu: string,
    temSubmenu: boolean,
  ): void {
    if (evento.key === "ArrowRight") {
      evento.preventDefault();
      setSubmenuAberto(null);
      focarItemNivel1(indice + 1);
      return;
    }
    if (evento.key === "ArrowLeft") {
      evento.preventDefault();
      setSubmenuAberto(null);
      focarItemNivel1(indice - 1);
      return;
    }
    if (evento.key === "Home") {
      evento.preventDefault();
      setSubmenuAberto(null);
      focarItemNivel1(0);
      return;
    }
    if (evento.key === "End") {
      evento.preventDefault();
      setSubmenuAberto(null);
      focarItemNivel1(itensBarra.length - 1);
      return;
    }
    if (
      temSubmenu &&
      (evento.key === "ArrowDown" || evento.key === "Enter" || evento.key === " ")
    ) {
      evento.preventDefault();
      abrirSubmenuEFocar(idMenu);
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
    if (evento.key === "ArrowDown") {
      evento.preventDefault();
      const proximo = (indiceSub + 1) % totalSub;
      subitensRef.current[proximo]?.focus();
      return;
    }
    if (evento.key === "ArrowUp") {
      evento.preventDefault();
      const anterior = (indiceSub - 1 + totalSub) % totalSub;
      subitensRef.current[anterior]?.focus();
      return;
    }
    if (evento.key === "Home") {
      evento.preventDefault();
      subitensRef.current[0]?.focus();
      return;
    }
    if (evento.key === "End") {
      evento.preventDefault();
      subitensRef.current[totalSub - 1]?.focus();
      return;
    }
    if (evento.key === "Escape") {
      evento.preventDefault();
      evento.stopPropagation();
      setSubmenuAberto(null);
      focarItemNivel1(indicePai);
      return;
    }
    if (evento.key === "ArrowRight") {
      evento.preventDefault();
      setSubmenuAberto(null);
      focarItemNivel1(indicePai + 1);
      return;
    }
    if (evento.key === "ArrowLeft") {
      evento.preventDefault();
      setSubmenuAberto(null);
      focarItemNivel1(indicePai - 1);
    }
  }

  async function aoSair(): Promise<void> {
    try {
      await fazerLogout();
    } finally {
      onLogout?.();
    }
  }

  const linksMais = excedentes.map((item) => ({
    id: item.id,
    rotulo: item.rotulo,
    para: item.para ?? item.subitens?.[0]?.para ?? "/",
  }));

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Ir para o conteúdo
      </a>

      <header className="topbar">
        <div className="shell-topbar-esquerda">
          <button
            type="button"
            className="btn-nav shell-btn-menu-mobile"
            aria-label="Abrir menu de navegação"
            aria-expanded={menuMobileAberto}
            onClick={() => setMenuMobileAberto(true)}
          >
            <Menu size={18} aria-hidden="true" />
          </button>
          <Link className="topbar-marca" to="/">
            Plataforma Pinciara v6
          </Link>

          <nav
            ref={navRef}
            className="shell-nav-desktop"
            aria-label="Navegação principal"
            style={{ minWidth: 0, flex: 1 }}
          >
            <div role="menubar" aria-label="Módulos" className="shell-nav-lista">
              {itensBarra.map((entrada, indice) => {
                if (entrada.ehMais) {
                  const aberto = submenuAberto === "mais";
                  return (
                    <div key="mais" role="none" className="shell-nav-item">
                      <button
                        ref={(el) => {
                          itensNivel1Ref.current[indice] = el;
                        }}
                        type="button"
                        role="menuitem"
                        aria-haspopup="menu"
                        aria-expanded={aberto}
                        tabIndex={indice === indiceAtivo ? 0 : -1}
                        className="shell-nav-link"
                        onClick={() =>
                          aberto ? setSubmenuAberto(null) : abrirSubmenuEFocar("mais")
                        }
                        onKeyDown={(e) => aoTeclarItemNivel1(e, indice, "mais", true)}
                      >
                        <MoreHorizontal size={16} aria-hidden="true" />
                        <span>Mais</span>
                      </button>

                      {aberto ? (
                        <div role="menu" aria-label="Mais módulos" className="shell-submenu">
                          {linksMais.map((sub, subIdx) => (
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
                                onKeyDown={(e) =>
                                  aoTeclarSubitem(e, subIdx, linksMais.length, indice)
                                }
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

                const item = entrada.item as ItemMenuShell;
                const ativo = rotaCorrespondeItem(location.pathname, item);

                if (item.subitens && item.subitens.length > 0) {
                  const subitens = item.subitens;
                  const aberto = submenuAberto === item.id;
                  return (
                    <div key={item.id} role="none" className="shell-nav-item">
                      <button
                        ref={(el) => {
                          itensNivel1Ref.current[indice] = el;
                        }}
                        type="button"
                        role="menuitem"
                        aria-haspopup="menu"
                        aria-expanded={aberto}
                        aria-current={ativo ? "page" : undefined}
                        tabIndex={indice === indiceAtivo ? 0 : -1}
                        className="shell-nav-link"
                        onClick={() =>
                          aberto ? setSubmenuAberto(null) : abrirSubmenuEFocar(item.id)
                        }
                        onKeyDown={(e) => aoTeclarItemNivel1(e, indice, item.id, true)}
                      >
                        <span>{item.rotulo}</span>
                        <ChevronDown size={14} aria-hidden="true" />
                      </button>

                      {aberto ? (
                        <div role="menu" aria-label={item.rotulo} className="shell-submenu">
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
                                onKeyDown={(e) =>
                                  aoTeclarSubitem(e, subIdx, subitens.length, indice)
                                }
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
                  <div key={item.id} role="none" className="shell-nav-item">
                    <Link
                      ref={(el) => {
                        itensNivel1Ref.current[indice] = el;
                      }}
                      role="menuitem"
                      to={item.para ?? "/"}
                      aria-current={ativo ? "page" : undefined}
                      tabIndex={indice === indiceAtivo ? 0 : -1}
                      className="shell-nav-link"
                      onClick={() => setSubmenuAberto(null)}
                      onKeyDown={(e) => aoTeclarItemNivel1(e, indice, item.id, false)}
                    >
                      {item.rotulo}
                    </Link>
                  </div>
                );
              })}
            </div>
          </nav>
        </div>

        <div className="shell-topbar-controles">
          <button type="button" className="btn-nav" onClick={() => setBuscaAberta(true)}>
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Buscar</span>
            <span className="shell-texto-desktop" aria-hidden="true">
              Buscar
            </span>
            <kbd className="shell-kbd">Ctrl+K</kbd>
          </button>

          <SinoAvisos />

          <button
            type="button"
            className="btn-nav"
            onClick={alternar}
            aria-pressed={ehEscuro}
            aria-label={ehEscuro ? "Alternar tema escuro" : "Alternar tema claro"}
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
        <nav aria-label="Navegação móvel" className="pilha-sm">
          {itensVisiveis.map((item) =>
            item.subitens && item.subitens.length > 0 ? (
              <div key={item.id} className="pilha-sm">
                <strong style={{ fontSize: 12, color: "var(--muted)", paddingInline: 12 }}>
                  {item.rotulo}
                </strong>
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

      <BuscaGlobalDialog aberto={buscaAberta} aoFechar={() => setBuscaAberta(false)} />
    </div>
  );
}
