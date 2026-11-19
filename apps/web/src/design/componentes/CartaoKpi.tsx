import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";

export interface CartaoKpiProps {
  titulo: string;
  valor: string;
  variacao?: {
    direcao: "alta" | "baixa" | "estavel";
    sentido?: "ok" | "erro" | "neutro";
    texto: string;
  };
}

export function CartaoKpi({ titulo, valor, variacao }: CartaoKpiProps) {
  const sentidoClasse = variacao?.sentido ?? "neutro";
  return (
    <article className="kpi-card">
      <h3 className="kpi-titulo">{titulo}</h3>
      <div className="kpi-valor num">{valor}</div>
      {variacao ? (
        <div className={`kpi-variacao kpi-variacao-${sentidoClasse}`}>
          {variacao.direcao === "alta" ? (
            <ArrowUpRight size={14} aria-hidden="true" />
          ) : variacao.direcao === "baixa" ? (
            <ArrowDownRight size={14} aria-hidden="true" />
          ) : (
            <Minus size={14} aria-hidden="true" />
          )}
          <span>{variacao.texto}</span>
        </div>
      ) : null}
    </article>
  );
}
