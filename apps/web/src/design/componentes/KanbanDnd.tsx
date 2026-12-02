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
import { type ReactNode, useState } from "react";
import { SeloStatus, type TomStatus } from "./SeloStatus.js";

export interface CardKanbanDnd {
  id: string | number;
  titulo: string;
  subtitulo?: string;
  responsavel?: string;
  prazo?: string;
  rotulo?: { texto: string; tom: TomStatus };
  /** Faixa colorida no topo do card (etiqueta estilo Trello). */
  faixa?: { cor: string; texto: string; rotuloAcessivel: string };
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
  onAbrirCard?: (card: T) => void;
  destinosPermitidos?: readonly { chave: string; titulo: string }[];
  ariaLabel?: string;
}

function CartaoArrastavel<T extends CardKanbanDnd>({
  card,
  colunaAtual,
  destinos,
  onMover,
  obterAcoesCard,
  onAbrirCard,
}: {
  card: T;
  colunaAtual: string;
  destinos: readonly { chave: string; titulo: string }[];
  onMover: (cardId: T["id"], paraColuna: string) => void;
  obterAcoesCard?: ((card: T) => ReactNode) | undefined;
  onAbrirCard?: ((card: T) => void) | undefined;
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
    <article
      ref={setNodeRef}
      className={onAbrirCard ? "kanban-card kanban-card-clicavel" : "kanban-card"}
      style={estilo}
      onClick={
        onAbrirCard
          ? (e) => {
              if ((e.target as HTMLElement).closest("button, a, select, input, label")) {
                return;
              }
              onAbrirCard(card);
            }
          : undefined
      }
      onKeyDown={
        onAbrirCard
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                if ((e.target as HTMLElement).closest("button, a, select, input, label")) {
                  return;
                }
                e.preventDefault();
                onAbrirCard(card);
              }
            }
          : undefined
      }
    >
      {card.faixa ? (
        <span
          title={card.faixa.rotuloAcessivel}
          style={{
            alignSelf: "flex-start",
            minWidth: 40,
            minHeight: 8,
            padding: card.faixa.texto ? "1px 8px" : 0,
            borderRadius: 4,
            background: card.faixa.cor,
            color: "#fff",
            fontSize: 11,
            fontWeight: 600,
            lineHeight: "16px",
          }}
        >
          <span aria-hidden="true">{card.faixa.texto}</span>
          <span className="sr-only">{card.faixa.rotuloAcessivel}</span>
        </span>
      ) : null}
      <div className="kanban-card-topo">
        {!bloqueado ? (
          <button
            type="button"
            className="btn btn-terciario btn-sm kanban-alca"
            aria-label={`Arrastar ${card.titulo}`}
            {...listeners}
            {...attributes}
          >
            <GripVertical size={14} aria-hidden="true" />
          </button>
        ) : null}
        <strong className="kanban-card-titulo">{card.titulo}</strong>
      </div>

      {card.rotulo ? (
        <div className="kanban-card-selo">
          <SeloStatus tom={card.rotulo.tom} texto={card.rotulo.texto} />
        </div>
      ) : null}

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
            className="campo-select"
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
  ativaMobile,
  destinos,
  onMover,
  obterAcoesCard,
  onAbrirCard,
}: {
  col: ColunaKanbanDnd<T>;
  ativaMobile: boolean;
  destinos: readonly { chave: string; titulo: string }[];
  onMover: (cardId: T["id"], paraColuna: string) => void;
  obterAcoesCard?: ((card: T) => ReactNode) | undefined;
  onAbrirCard?: ((card: T) => void) | undefined;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: col.chave,
    disabled: Boolean(col.somenteLeitura),
  });

  return (
    <section
      ref={setNodeRef}
      className="kanban-coluna"
      data-ativa-mobile={ativaMobile ? "true" : "false"}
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
            onAbrirCard={onAbrirCard}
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
  onAbrirCard,
  destinosPermitidos,
  ariaLabel = "Quadro Kanban",
}: KanbanDndProps<T>) {
  const [colunaAtivaMobile, setColunaAtivaMobile] = useState<string>(colunas[0]?.chave ?? "");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const destinos =
    destinosPermitidos ??
    colunas.filter((c) => !c.somenteLeitura).map((c) => ({ chave: c.chave, titulo: c.titulo }));

  const chaveAtiva = colunas.some((c) => c.chave === colunaAtivaMobile)
    ? colunaAtivaMobile
    : (colunas[0]?.chave ?? "");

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
      <div className="kanban-chips-mobile" role="tablist" aria-label={`Etapas de ${ariaLabel}`}>
        {colunas.map((col) => (
          <button
            key={col.chave}
            type="button"
            role="tab"
            aria-selected={col.chave === chaveAtiva}
            className={col.chave === chaveAtiva ? "btn btn-primario btn-sm" : "btn btn-sm"}
            onClick={() => setColunaAtivaMobile(col.chave)}
          >
            {col.titulo} ({col.cards.length})
          </button>
        ))}
      </div>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: região rolável precisa de foco por teclado (WCAG scrollable-region-focusable) */}
      <section className="kanban-quadro" aria-label={ariaLabel} tabIndex={0}>
        {colunas.map((col) => (
          <ColunaDroppable
            key={col.chave}
            col={col}
            ativaMobile={col.chave === chaveAtiva}
            destinos={destinos}
            onMover={onMover}
            obterAcoesCard={obterAcoesCard}
            onAbrirCard={onAbrirCard}
          />
        ))}
      </section>
    </DndContext>
  );
}
