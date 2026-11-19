import type { ButtonHTMLAttributes, ReactNode } from "react";

export type VarianteBotao = "primario" | "secundario" | "perigo" | "fantasma";

export interface BotaoProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: VarianteBotao;
  tamanho?: "padrao" | "sm";
  icone?: ReactNode;
  children: ReactNode;
}

export function Botao({
  variante = "secundario",
  tamanho = "padrao",
  icone,
  type = "button",
  className = "",
  children,
  ...resto
}: BotaoProps) {
  const classes = [
    "btn",
    variante !== "secundario" ? `btn-${variante}` : "",
    tamanho === "sm" ? "btn-sm" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button type={type} className={classes} {...resto}>
      {icone ? <span aria-hidden="true">{icone}</span> : null}
      <span>{children}</span>
    </button>
  );
}
