import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef } from "react";
import { Botao } from "./Botao.js";

const TRANSICAO_ERP = { duration: 0.16, ease: "easeOut" } as const;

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

function ConfirmacaoModal({
  titulo,
  mensagem,
  dependencias,
  textoConfirmar = "Confirmar",
  destrutiva = false,
  carregando = false,
  onConfirmar,
  onCancelar,
}: Omit<ConfirmacaoDialogProps, "aberto">) {
  const ref = useRef<HTMLDialogElement>(null);
  const ultimoFoco = useRef(document.activeElement as HTMLElement | null);
  const tituloId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) {
      return;
    }
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else {
      dialog.setAttribute("open", "");
    }
    return () => {
      if (typeof dialog.close === "function" && dialog.open) {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
      ultimoFoco.current?.focus?.();
    };
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) {
      return;
    }
    const aoFechar = () => onCancelar();
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancelar();
      }
    };
    dialog.addEventListener("close", aoFechar);
    dialog.addEventListener("keydown", aoTeclar);
    return () => {
      dialog.removeEventListener("close", aoFechar);
      dialog.removeEventListener("keydown", aoTeclar);
    };
  }, [onCancelar]);

  return (
    <>
      <motion.div
        className="dialog-backdrop-motion"
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={TRANSICAO_ERP}
        onClick={onCancelar}
      />
      <motion.dialog
        ref={ref}
        className="modal-confirmacao"
        aria-labelledby={tituloId}
        aria-describedby={descId}
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.97 }}
        transition={TRANSICAO_ERP}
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
      </motion.dialog>
    </>
  );
}

export function ConfirmacaoDialog({ aberto, ...props }: ConfirmacaoDialogProps) {
  return (
    <AnimatePresence>
      {aberto ? <ConfirmacaoModal key="confirmacao" {...props} /> : null}
    </AnimatePresence>
  );
}
