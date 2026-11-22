import { ChevronDown, HelpCircle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Link } from "react-router";

const TRANSICAO_ERP = { duration: 0.16, ease: "easeOut" } as const;

export interface ComoFuncionaProps {
  chaveArmazenamento: string;
  titulo: string;
  resumo: string;
  passos: readonly string[];
  linkAjuda?: string;
}

function lerAberturaInicial(chave: string): boolean {
  try {
    return localStorage.getItem(`pinciara:ajuda-vista:${chave}`) !== "fechada";
  } catch {
    return true;
  }
}

export function ComoFunciona({
  chaveArmazenamento,
  titulo,
  resumo,
  passos,
  linkAjuda = "/ajuda",
}: ComoFuncionaProps) {
  const [aberto, setAberto] = useState(() => lerAberturaInicial(chaveArmazenamento));

  function alternar(proximo: boolean) {
    setAberto(proximo);
    try {
      localStorage.setItem(
        `pinciara:ajuda-vista:${chaveArmazenamento}`,
        proximo ? "aberta" : "fechada",
      );
    } catch {
      // Ambiente sem localStorage persistente.
    }
  }

  return (
    <details
      className="cartao"
      open={aberto}
      onToggle={(e) => alternar((e.currentTarget as HTMLDetailsElement).open)}
      style={{ marginBottom: 16 }}
    >
      <summary
        style={{
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          fontWeight: 600,
          listStyle: "none",
        }}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <HelpCircle size={16} aria-hidden="true" />
          <span>Como funciona: {titulo}</span>
        </span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          style={{
            transform: aberto ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 150ms ease",
          }}
        />
      </summary>
      <AnimatePresence initial={false}>
        {aberto ? (
          <motion.div
            key="conteudo"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={TRANSICAO_ERP}
            style={{ overflow: "hidden" }}
          >
            <div style={{ marginTop: 10, display: "grid", gap: 8, fontSize: 13 }}>
              <p style={{ margin: 0, color: "var(--muted)" }}>{resumo}</p>
              <ol style={{ margin: 0, paddingInlineStart: 20, display: "grid", gap: 4 }}>
                {passos.map((passo) => (
                  <li key={passo}>{passo}</li>
                ))}
              </ol>
              {linkAjuda ? (
                <div>
                  <Link to={linkAjuda} className="link-inline" style={{ fontSize: 13 }}>
                    Abrir guia completo: do contrato ao repasse
                  </Link>
                </div>
              ) : null}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </details>
  );
}
