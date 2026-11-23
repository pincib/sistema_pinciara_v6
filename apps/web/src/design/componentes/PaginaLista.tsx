import { Search } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { FaixaPendencia } from "./EstadosEFaixas.js";

export interface PaginaListaProps {
  titulo: string;
  subtitulo?: string;
  acoes?: ReactNode;
  pendencia?: { mensagem: string; acao?: ReactNode };
  kpis?: ReactNode;
  filtroAtivoTexto?: string;
  busca?: {
    valor: string;
    rotulo?: string;
    placeholder?: string;
    onMudar: (valor: string) => void;
  };
  filtrosExtras?: ReactNode;
  barraLote?: { quantidade: number; acoes: ReactNode };
  children: ReactNode;
}

export function PaginaLista({
  titulo,
  subtitulo,
  acoes,
  pendencia,
  kpis,
  filtroAtivoTexto,
  busca,
  filtrosExtras,
  barraLote,
  children,
}: PaginaListaProps) {
  const buscaId = useId();
  const [termo, setTermo] = useState(busca?.valor ?? "");
  const onMudarRef = useRef(busca?.onMudar);
  onMudarRef.current = busca?.onMudar;

  useEffect(() => {
    setTermo(busca?.valor ?? "");
  }, [busca?.valor]);

  useEffect(() => {
    if (!busca || termo === busca.valor) return;
    const timer = setTimeout(() => onMudarRef.current?.(termo), 250);
    return () => clearTimeout(timer);
  }, [termo, busca]);

  return (
    <section aria-labelledby={`${buscaId}-titulo`}>
      <header className="lista-cabecalho">
        <div>
          <h1 id={`${buscaId}-titulo`} className="titulo-pagina" tabIndex={-1}>
            {titulo}
          </h1>
          {subtitulo ? <p className="texto-apoio">{subtitulo}</p> : null}
        </div>
        {acoes ? <div className="lista-acoes">{acoes}</div> : null}
      </header>

      {pendencia ? <FaixaPendencia mensagem={pendencia.mensagem} acao={pendencia.acao} /> : null}

      {kpis ? <div className="mb-16">{kpis}</div> : null}

      {busca || filtroAtivoTexto || filtrosExtras ? (
        <div className="lista-filtros">
          <div className="lista-filtros-grupo">
            {busca ? (
              <search>
                <label htmlFor={buscaId} className="visually-hidden">
                  {busca.rotulo ?? "Buscar registros"}
                </label>
                <div className="lista-busca-wrap">
                  <Search size={15} aria-hidden="true" />
                  <input
                    id={buscaId}
                    type="search"
                    className="campo-input lista-busca-input"
                    value={termo}
                    placeholder={busca.placeholder ?? "Buscar..."}
                    onChange={(e) => setTermo(e.target.value)}
                  />
                </div>
              </search>
            ) : null}
            {filtrosExtras}
          </div>
          {filtroAtivoTexto ? <span className="texto-apoio">{filtroAtivoTexto}</span> : null}
        </div>
      ) : null}

      {barraLote && barraLote.quantidade > 0 ? (
        <section className="lista-lote" aria-label="Ações em lote">
          <strong>{barraLote.quantidade} selecionado(s)</strong>
          <div className="lista-acoes">{barraLote.acoes}</div>
        </section>
      ) : null}

      {children}
    </section>
  );
}
