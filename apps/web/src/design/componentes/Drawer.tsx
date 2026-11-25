import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { Botao } from "./Botao.js";

const TRANSICAO_ERP = { duration: 0.16, ease: "easeOut" } as const;

export interface DrawerProps {
  aberto: boolean;
  titulo: string;
  onFechar: () => void;
  rodape?: ReactNode;
  children: ReactNode;
}

function DrawerPainel({ titulo, onFechar, rodape, children }: Omit<DrawerProps, "aberto">) {
  const ref = useRef<HTMLDialogElement>(null);
  const ultimoFoco = useRef(document.activeElement as HTMLElement | null);
  const tituloId = useId();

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
      const gatilho = ultimoFoco.current;
      if (gatilho && typeof gatilho.focus === "function") {
        gatilho.focus();
      }
    };
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) {
      return;
    }
    const aoFechar = () => {
      onFechar();
    };
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onFechar();
      }
    };
    dialog.addEventListener("close", aoFechar);
    dialog.addEventListener("keydown", aoTeclar);
    return () => {
      dialog.removeEventListener("close", aoFechar);
      dialog.removeEventListener("keydown", aoTeclar);
    };
  }, [onFechar]);

  return (
    <>
      <motion.div
        className="dialog-backdrop-motion"
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={TRANSICAO_ERP}
        onClick={onFechar}
      />
      <motion.dialog
        ref={ref}
        className="drawer-440"
        aria-labelledby={tituloId}
        initial={{ x: "100%", opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: "100%", opacity: 0 }}
        transition={TRANSICAO_ERP}
      >
        <div className="drawer-cabecalho">
          <h2 id={tituloId} className="drawer-titulo">
            {titulo}
          </h2>
          <Botao
            variante="fantasma"
            tamanho="sm"
            icone={<X size={16} aria-hidden="true" />}
            onClick={onFechar}
          >
            Fechar
          </Botao>
        </div>
        <div className="drawer-corpo">{children}</div>
        {rodape ? <div className="drawer-rodape">{rodape}</div> : null}
      </motion.dialog>
    </>
  );
}

export function Drawer({ aberto, titulo, onFechar, rodape, children }: DrawerProps) {
  return (
    <AnimatePresence>
      {aberto ? (
        <DrawerPainel key="drawer" titulo={titulo} onFechar={onFechar} rodape={rodape}>
          {children}
        </DrawerPainel>
      ) : null}
    </AnimatePresence>
  );
}
