import { useEffect, useId, useRef } from "react";
import { Botao } from "./Botao.js";

export interface ConfirmacaoDialogProps {
  aberto: boolean;
  titulo: string;
  mensagem: string;
  dependencias?: readonly string[];
  textoConfirmar?: string;
  destrutiva?: boolean;
  carregando?: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
}

export function ConfirmacaoDialog({
  aberto,
  titulo,
  mensagem,
  dependencias,
  textoConfirmar = "Confirmar",
  destrutiva = false,
  carregando = false,
  onConfirmar,
  onCancelar,
}: ConfirmacaoDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const tituloId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) {
      return;
    }
    if (aberto) {
      if (typeof dialog.showModal === "function") {
        if (!dialog.open) {
          dialog.showModal();
        }
      } else {
        dialog.setAttribute("open", "");
      }
    } else if (typeof dialog.close === "function" && dialog.open) {
      dialog.close();
    } else {
      dialog.removeAttribute("open");
    }
  }, [aberto]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) {
      return;
    }
    const aoFechar = () => onCancelar();
    dialog.addEventListener("close", aoFechar);
    return () => dialog.removeEventListener("close", aoFechar);
  }, [onCancelar]);

  return (
    <dialog
      ref={ref}
      className="modal-confirmacao"
      aria-labelledby={tituloId}
      aria-describedby={descId}
    >
      <h2 id={tituloId} className="drawer-titulo">
        {titulo}
      </h2>
      <p id={descId} style={{ margin: 0 }}>
        {mensagem}
      </p>
      {dependencias && dependencias.length > 0 ? (
        <div>
          <strong style={{ fontSize: 13 }}>Dependências vinculadas:</strong>
          <ul style={{ margin: "6px 0 0", paddingInlineStart: 18 }}>
            {dependencias.map((dep) => (
              <li key={dep}>{dep}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="modal-acoes">
        <Botao variante="secundario" autoFocus onClick={onCancelar} disabled={carregando}>
          Cancelar
        </Botao>
        <Botao
          variante={destrutiva ? "perigo" : "primario"}
          onClick={onConfirmar}
          disabled={carregando}
        >
          {carregando ? "Processando..." : textoConfirmar}
        </Botao>
      </div>
    </dialog>
  );
}
