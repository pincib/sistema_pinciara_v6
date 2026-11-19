import { Search } from "lucide-react";
import { type ReactNode, useId } from "react";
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

      {kpis ? <div style={{ marginBottom: 16 }}>{kpis}</div> : null}

      {busca || filtroAtivoTexto || filtrosExtras ? (
        <div className="lista-filtros">
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            {busca ? (
              <search>
                <label htmlFor={buscaId} className="visually-hidden">
                  {busca.rotulo ?? "Buscar registros"}
                </label>
                <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <Search size={15} aria-hidden="true" />
                  <input
                    id={buscaId}
                    type="search"
                    className="campo-input"
                    style={{ width: 280 }}
                    value={busca.valor}
                    placeholder={busca.placeholder ?? "Buscar..."}
                    onChange={(e) => busca.onMudar(e.target.value)}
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
