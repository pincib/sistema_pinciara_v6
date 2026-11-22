import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Botao } from "./Botao.js";

const TRANSICAO_ERP = { duration: 0.16, ease: "easeOut" } as const;

export type TipoToast = "sucesso" | "erro" | "info";

export interface ItemToast {
  id: number;
  tipo: TipoToast;
  mensagem: string;
}

interface ContextoToast {
  notificar: (tipo: TipoToast, mensagem: string) => void;
}

const ToastContext = createContext<ContextoToast | null>(null);

function ToastCartao({ item, onRemover }: { item: ItemToast; onRemover: (id: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pausado, setPausado] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    if ("showPopover" in el && typeof el.showPopover === "function") {
      try {
        el.showPopover();
      } catch {
        // Fallback seguro para ambientes sem suporte completo ao Top Layer
      }
    }
    const pausar = () => setPausado(true);
    const retomar = () => setPausado(false);
    el.addEventListener("mouseenter", pausar);
    el.addEventListener("mouseleave", retomar);
    el.addEventListener("focusin", pausar);
    el.addEventListener("focusout", retomar);
    return () => {
      el.removeEventListener("mouseenter", pausar);
      el.removeEventListener("mouseleave", retomar);
      el.removeEventListener("focusin", pausar);
      el.removeEventListener("focusout", retomar);
    };
  }, []);

  useEffect(() => {
    if (pausado) {
      return;
    }
    const timer = window.setTimeout(() => onRemover(item.id), 5000);
    return () => window.clearTimeout(timer);
  }, [item.id, onRemover, pausado]);

  const classeTom =
    item.tipo === "sucesso" ? "toast-ok" : item.tipo === "erro" ? "toast-erro" : "toast-info";

  return (
    <motion.div
      ref={ref}
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
      transition={TRANSICAO_ERP}
      popover="manual"
      className={`toast-item ${classeTom}`}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {item.tipo === "sucesso" ? (
          <CheckCircle2 size={16} aria-hidden="true" />
        ) : item.tipo === "erro" ? (
          <AlertCircle size={16} aria-hidden="true" />
        ) : (
          <Info size={16} aria-hidden="true" />
        )}
        <span>{item.mensagem}</span>
      </div>
      <Botao
        variante="fantasma"
        tamanho="sm"
        icone={<X size={14} aria-hidden="true" />}
        onClick={() => onRemover(item.id)}
      >
        Fechar
      </Botao>
    </motion.div>
  );
}

export function ProvedorToast({ children }: { children: ReactNode }) {
  const [itens, setItens] = useState<ItemToast[]>([]);
  const [anuncio, setAnuncio] = useState("");
  const proxIdRef = useRef(1);

  const remover = useCallback((id: number) => {
    setItens((atual) => atual.filter((i) => i.id !== id));
  }, []);

  const notificar = useCallback((tipo: TipoToast, mensagem: string) => {
    const id = proxIdRef.current++;
    setItens((atual) => [...atual, { id, tipo, mensagem }]);
    setAnuncio(mensagem);
  }, []);

  const valor = useMemo(() => ({ notificar }), [notificar]);

  return (
    <ToastContext.Provider value={valor}>
      {children}
      <output className="visually-hidden" aria-live="polite" aria-atomic="true">
        {anuncio}
      </output>
      <section className="toast-regiao" aria-label="Notificações">
        <AnimatePresence initial={false}>
          {itens.map((item) => (
            <ToastCartao key={item.id} item={item} onRemover={remover} />
          ))}
        </AnimatePresence>
      </section>
    </ToastContext.Provider>
  );
}

export function useToast(): ContextoToast {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      notificar: () => {},
    };
  }
  return ctx;
}
