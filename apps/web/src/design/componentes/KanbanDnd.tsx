import {
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { GripVertical } from "lucide-react";
import type { ReactNode } from "react";
import { SeloStatus, type TomStatus } from "./SeloStatus.js";

export interface CardKanbanDnd {
  id: string | number;
  titulo: string;
  subtitulo?: string;
  responsavel?: string;
  prazo?: string;
  rotulo?: { texto: string; tom: TomStatus };
  somenteLeitura?: boolean;
}

export interface ColunaKanbanDnd<T extends CardKanbanDnd> {
  chave: string;
  titulo: string;
  cards: readonly T[];
  somenteLeitura?: boolean;
  acaoCabecalho?: ReactNode;
}

export interface KanbanDndProps<T extends CardKanbanDnd> {
  colunas: readonly ColunaKanbanDnd<T>[];
  onMover: (cardId: T["id"], paraColuna: string) => void;
  obterAcoesCard?: (card: T) => ReactNode;
  destinosPermitidos?: readonly { chave: string; titulo: string }[];
  ariaLabel?: string;
}

function CartaoArrastavel<T extends CardKanbanDnd>({
  card,
  colunaAtual,
  destinos,
  onMover,
  obterAcoesCard,
}: {
  card: T;
  colunaAtual: string;
  destinos: readonly { chave: string; titulo: string }[];
  onMover: (cardId: T["id"], paraColuna: string) => void;
  obterAcoesCard?: ((card: T) => ReactNode) | undefined;
}) {
  const bloqueado = Boolean(card.somenteLeitura);
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: String(card.id),
    disabled: bloqueado,
    data: { colunaAtual, cardId: card.id },
  });

  const estilo = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        opacity: isDragging ? 0.7 : 1,
      }
    : undefined;

  return (
    <article ref={setNodeRef} className="kanban-card" style={estilo}>
      <div
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
          {!bloqueado ? (
            <button
              type="button"
              className="btn btn-fantasma btn-sm"
              aria-label={`Arrastar ${card.titulo}`}
              style={{ padding: "2px 4px", minHeight: 24, cursor: "grab" }}
              {...listeners}
              {...attributes}
            >
              <GripVertical size={14} aria-hidden="true" />
            </button>
          ) : null}
          <strong>{card.titulo}</strong>
        </div>
        {card.rotulo ? <SeloStatus tom={card.rotulo.tom} texto={card.rotulo.texto} /> : null}
      </div>

      {card.subtitulo ? (
        <span className="texto-apoio" style={{ fontSize: 12 }}>
          {card.subtitulo}
        </span>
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

      {!bloqueado && destinos.length > 0 ? (
        <div>
          <label
            htmlFor={`mover-dnd-${colunaAtual}-${String(card.id)}`}
            className="visually-hidden"
          >
            {`Mover cartão ${card.titulo}`}
          </label>
          <select
            id={`mover-dnd-${colunaAtual}-${String(card.id)}`}
            className="campo-input"
            value={colunaAtual}
            aria-label={`Mover cartão ${card.titulo}`}
            onChange={(e) => {
              if (e.target.value !== colunaAtual) {
                onMover(card.id, e.target.value);
              }
            }}
          >
            {destinos.map((dest) => (
              <option key={dest.chave} value={dest.chave}>
                {dest.titulo}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {obterAcoesCard ? <div className="lista-acoes">{obterAcoesCard(card)}</div> : null}
    </article>
  );
}

function ColunaDroppable<T extends CardKanbanDnd>({
  col,
  destinos,
  onMover,
  obterAcoesCard,
}: {
  col: ColunaKanbanDnd<T>;
  destinos: readonly { chave: string; titulo: string }[];
  onMover: (cardId: T["id"], paraColuna: string) => void;
  obterAcoesCard?: ((card: T) => ReactNode) | undefined;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: col.chave,
    disabled: Boolean(col.somenteLeitura),
  });

  return (
    <section
      ref={setNodeRef}
      className="kanban-coluna"
      aria-label={`Coluna ${col.titulo}`}
      style={isOver ? { outline: "2px solid var(--focus)" } : undefined}
    >
      <div className="kanban-coluna-cabecalho">
        <span>{col.titulo}</span>
        <span className="num">{col.cards.length}</span>
      </div>
      {col.acaoCabecalho ? <div>{col.acaoCabecalho}</div> : null}
      <div className="kanban-lista">
        {col.cards.map((card) => (
          <CartaoArrastavel
            key={card.id}
            card={card}
            colunaAtual={col.chave}
            destinos={destinos}
            onMover={onMover}
            obterAcoesCard={obterAcoesCard}
          />
        ))}
      </div>
    </section>
  );
}

export function KanbanDnd<T extends CardKanbanDnd>({
  colunas,
  onMover,
  obterAcoesCard,
  destinosPermitidos,
  ariaLabel = "Quadro Kanban",
}: KanbanDndProps<T>) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const destinos =
    destinosPermitidos ??
    colunas.filter((c) => !c.somenteLeitura).map((c) => ({ chave: c.chave, titulo: c.titulo }));

  function aoSoltar(evento: DragEndEvent): void {
    const { active, over } = evento;
    if (!over) {
      return;
    }
    const colunaOrigem = active.data.current?.colunaAtual as string | undefined;
    const cardId = (active.data.current?.cardId as T["id"] | undefined) ?? active.id;
    const paraColuna = String(over.id);
    if (colunaOrigem !== paraColuna) {
      onMover(cardId, paraColuna);
    }
  }

  return (
    <DndContext sensors={sensors} onDragEnd={aoSoltar}>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: região rolável precisa de foco por teclado (WCAG scrollable-region-focusable) */}
      <section className="kanban-quadro" aria-label={ariaLabel} tabIndex={0}>
        {colunas.map((col) => (
          <ColunaDroppable
            key={col.chave}
            col={col}
            destinos={destinos}
            onMover={onMover}
            obterAcoesCard={obterAcoesCard}
          />
        ))}
      </section>
    </DndContext>
  );
}
