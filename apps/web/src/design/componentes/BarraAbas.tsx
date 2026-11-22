import { type KeyboardEvent, useRef } from "react";

export interface ItemAba<T extends string = string> {
  id: T;
  rotulo: string;
}

export interface BarraAbasProps<T extends string = string> {
  abas: ReadonlyArray<ItemAba<T>>;
  ativa: T;
  rotulo: string;
  onMudar: (id: T) => void;
  idPrefixo?: string;
}

export function BarraAbas<T extends string>({
  abas,
  ativa,
  rotulo,
  onMudar,
  idPrefixo = "aba",
}: BarraAbasProps<T>) {
  const botoesRef = useRef<Array<HTMLButtonElement | null>>([]);

  function aoTeclar(evento: KeyboardEvent<HTMLButtonElement>, indice: number): void {
    let proximo = -1;
    if (evento.key === "ArrowRight") {
      proximo = (indice + 1) % abas.length;
    } else if (evento.key === "ArrowLeft") {
      proximo = (indice - 1 + abas.length) % abas.length;
    } else if (evento.key === "Home") {
      proximo = 0;
    } else if (evento.key === "End") {
      proximo = abas.length - 1;
    }
    if (proximo < 0) {
      return;
    }
    evento.preventDefault();
    const destino = abas[proximo];
    if (!destino) {
      return;
    }
    onMudar(destino.id);
    const el = botoesRef.current[proximo];
    el?.focus();
    el?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }

  return (
    <div role="tablist" aria-label={rotulo} className="tabs-barra">
      {abas.map((aba, indice) => {
        const selecionada = aba.id === ativa;
        return (
          <button
            key={aba.id}
            ref={(el) => {
              botoesRef.current[indice] = el;
            }}
            id={`${idPrefixo}-${aba.id}`}
            type="button"
            role="tab"
            aria-selected={selecionada}
            tabIndex={selecionada ? 0 : -1}
            className="tab-btn"
            onClick={() => onMudar(aba.id)}
            onKeyDown={(e) => aoTeclar(e, indice)}
          >
            {aba.rotulo}
          </button>
        );
      })}
    </div>
  );
}
