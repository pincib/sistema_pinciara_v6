import { ChevronDown, ChevronRight, FileText, Folder } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type KeyboardEvent, useState } from "react";

const TRANSICAO_ERP = { duration: 0.16, ease: "easeOut" } as const;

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
      <AnimatePresence initial={false}>
        {temFilhos && expandido && no.filhos ? (
          <motion.div
            key="filhos"
            className="arvore-lista"
            role="group"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={TRANSICAO_ERP}
            style={{ overflow: "hidden" }}
          >
            {no.filhos.map((f) => (
              <ItemArvore
                key={f.id}
                no={f}
                selecionadoId={selecionadoId}
                onSelecionar={onSelecionar}
              />
            ))}
          </motion.div>
        ) : null}
      </AnimatePresence>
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
