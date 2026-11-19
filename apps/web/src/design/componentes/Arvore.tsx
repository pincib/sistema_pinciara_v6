import { ChevronDown, ChevronRight, FileText, Folder } from "lucide-react";
import { type KeyboardEvent, useState } from "react";

export interface NoArvore {
  id: string;
  titulo: string;
  filhos?: readonly NoArvore[];
}

export interface ArvoreProps {
  titulo: string;
  itens: readonly NoArvore[];
  selecionadoId?: string | null;
  onSelecionar?: (id: string) => void;
}

function ItemArvore({
  no,
  selecionadoId,
  onSelecionar,
}: {
  no: NoArvore;
  selecionadoId?: string | null | undefined;
  onSelecionar?: ((id: string) => void) | undefined;
}) {
  const temFilhos = Boolean(no.filhos && no.filhos.length > 0);
  const [expandido, setExpandido] = useState(false);
  const selecionado = selecionadoId === no.id;

  const alternar = () => {
    if (temFilhos) {
      setExpandido((v) => !v);
    }
    onSelecionar?.(no.id);
  };

  const aoTeclar = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) {
      return;
    }
    if (e.key === "ArrowRight" && temFilhos && !expandido) {
      e.preventDefault();
      setExpandido(true);
    } else if (e.key === "ArrowLeft" && temFilhos && expandido) {
      e.preventDefault();
      setExpandido(false);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      alternar();
    }
  };

  return (
    <div
      className="arvore-item"
      role="treeitem"
      aria-label={no.titulo}
      aria-expanded={temFilhos ? expandido : undefined}
      aria-selected={selecionado}
      tabIndex={0}
      onClick={(e) => {
        e.stopPropagation();
        alternar();
      }}
      onKeyDown={aoTeclar}
    >
      <div className="arvore-linha">
        {temFilhos ? (
          expandido ? (
            <ChevronDown size={14} aria-hidden="true" />
          ) : (
            <ChevronRight size={14} aria-hidden="true" />
          )
        ) : (
          <FileText size={14} aria-hidden="true" />
        )}
        {temFilhos ? <Folder size={14} aria-hidden="true" /> : null}
        <span>{no.titulo}</span>
      </div>
      {temFilhos && expandido && no.filhos ? (
        // biome-ignore lint/a11y/useSemanticElements: WAI-ARIA TreeView exige role="group" para subitens
        <div className="arvore-lista" role="group">
          {no.filhos.map((f) => (
            <ItemArvore
              key={f.id}
              no={f}
              selecionadoId={selecionadoId}
              onSelecionar={onSelecionar}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function Arvore({ titulo, itens, selecionadoId, onSelecionar }: ArvoreProps) {
  return (
    <div className="arvore-lista arvore-raiz" role="tree" aria-label={titulo}>
      {itens.map((no) => (
        <ItemArvore key={no.id} no={no} selecionadoId={selecionadoId} onSelecionar={onSelecionar} />
      ))}
    </div>
  );
}
