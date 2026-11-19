import { AlertCircle, AlertTriangle, CheckCircle2, Info, MinusCircle } from "lucide-react";

export type TomStatus = "ok" | "aviso" | "erro" | "info" | "neutro";

export interface SeloStatusProps {
  tom: TomStatus;
  texto: string;
}

function IconePorTom({ tom }: { tom: TomStatus }) {
  if (tom === "ok") {
    return <CheckCircle2 size={14} aria-hidden="true" />;
  }
  if (tom === "aviso") {
    return <AlertTriangle size={14} aria-hidden="true" />;
  }
  if (tom === "erro") {
    return <AlertCircle size={14} aria-hidden="true" />;
  }
  if (tom === "info") {
    return <Info size={14} aria-hidden="true" />;
  }
  return <MinusCircle size={14} aria-hidden="true" />;
}

export function SeloStatus({ tom, texto }: SeloStatusProps) {
  return (
    <span className={`selo selo-${tom}`}>
      <IconePorTom tom={tom} />
      <span>{texto}</span>
    </span>
  );
}
