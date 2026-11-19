import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { Botao } from "./Botao.js";

export interface DrawerProps {
  aberto: boolean;
  titulo: string;
  onFechar: () => void;
  rodape?: ReactNode;
  children: ReactNode;
}

export function Drawer({ aberto, titulo, onFechar, rodape, children }: DrawerProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const ultimoFocoRef = useRef<HTMLElement | null>(null);
  const tituloId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) {
      return;
    }

    if (aberto) {
      ultimoFocoRef.current = document.activeElement as HTMLElement | null;
      if (typeof dialog.showModal === "function") {
        if (!dialog.open) {
          dialog.showModal();
        }
      } else {
        dialog.setAttribute("open", "");
      }
    } else {
      if (typeof dialog.close === "function" && dialog.open) {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
      if (ultimoFocoRef.current && typeof ultimoFocoRef.current.focus === "function") {
        ultimoFocoRef.current.focus();
      }
    }
  }, [aberto]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) {
      return;
    }
    const aoFechar = () => {
      onFechar();
    };
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape" && aberto) {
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
  }, [aberto, onFechar]);

  return (
    <dialog ref={ref} className="drawer-440" aria-labelledby={tituloId}>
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
    </dialog>
  );
}
