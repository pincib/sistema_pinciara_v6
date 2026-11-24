import { motion } from "motion/react";
import { useState } from "react";
import { SeloStatus, type TomStatus } from "./SeloStatus.js";

const TRANSICAO_ERP = { duration: 0.16, ease: "easeOut" } as const;

export interface CardKanbanBase {
  id: string | number;
  titulo: string;
  responsavel?: string;
  prazo?: string;
  rotulo?: { texto: string; tom: TomStatus };
}

export interface ColunaKanbanBase<T extends CardKanbanBase> {
  chave: string;
  titulo: string;
  cards: readonly T[];
}

export interface KanbanBaseProps<T extends CardKanbanBase> {
  colunas: readonly ColunaKanbanBase<T>[];
  onMover: (cardId: T["id"], paraColuna: string) => void;
  obterAcoesCard?: (card: T) => React.ReactNode;
}

export function KanbanBase<T extends CardKanbanBase>({
  colunas,
  onMover,
  obterAcoesCard,
}: KanbanBaseProps<T>) {
  const [arrastandoId, setArrastandoId] = useState<string | null>(null);

  return (
    <section
      className="kanban-quadro"
      aria-label="Quadro Kanban"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: região rolável precisa de foco por teclado (WCAG scrollable-region-focusable)
      tabIndex={0}
    >
      {colunas.map((col) => (
        <section
          key={col.chave}
          className="kanban-coluna"
          aria-label={`Coluna ${col.titulo}`}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const raw = e.dataTransfer?.getData("text/plain") ?? arrastandoId;
            if (raw) {
              const card = colunas.flatMap((c) => c.cards).find((c) => String(c.id) === raw);
              if (card) {
                onMover(card.id, col.chave);
              }
            }
            setArrastandoId(null);
          }}
        >
          <div className="kanban-coluna-cabecalho">
            <span>{col.titulo}</span>
            <span className="num">{col.cards.length}</span>
          </div>
          <div className="kanban-lista">
            {col.cards.map((card) => (
              <motion.div key={card.id} layout="position" transition={TRANSICAO_ERP}>
                <article
                  className="kanban-card"
                  draggable
                  onDragStart={(e) => {
                    const sid = String(card.id);
                    setArrastandoId(sid);
                    e.dataTransfer?.setData("text/plain", sid);
                  }}
                  onDragEnd={() => setArrastandoId(null)}
                >
                  <div className="kanban-card-topo">
                    <strong className="kanban-card-titulo">{card.titulo}</strong>
                  </div>
                  {card.rotulo ? (
                    <div className="kanban-card-selo">
                      <SeloStatus tom={card.rotulo.tom} texto={card.rotulo.texto} />
                    </div>
                  ) : null}
                  {card.responsavel ? (
                    <span className="texto-apoio" style={{ fontSize: 12 }}>
                      Responsável: {card.responsavel}
                    </span>
                  ) : null}
                  {card.prazo ? (
                    <span className="texto-apoio" style={{ fontSize: 12 }}>
                      Prazo: {card.prazo}
                    </span>
                  ) : null}
                  <div>
                    <label
                      htmlFor={`mover-${col.chave}-${String(card.id)}`}
                      className="visually-hidden"
                    >
                      {`Mover cartão ${card.titulo}`}
                    </label>
                    <select
                      id={`mover-${col.chave}-${String(card.id)}`}
                      className="campo-select"
                      value={col.chave}
                      onChange={(e) => {
                        if (e.target.value !== col.chave) {
                          onMover(card.id, e.target.value);
                        }
                      }}
                    >
                      {colunas.map((dest) => (
                        <option key={dest.chave} value={dest.chave}>
                          Mover para: {dest.titulo}
                        </option>
                      ))}
                    </select>
                  </div>
                  {obterAcoesCard ? obterAcoesCard(card) : null}
                </article>
              </motion.div>
            ))}
          </div>
        </section>
      ))}
    </section>
  );
}
