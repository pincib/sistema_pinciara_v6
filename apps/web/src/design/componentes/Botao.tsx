import type { ButtonHTMLAttributes, ReactNode } from "react";

export type VarianteBotao = "primario" | "secundario" | "terciario" | "perigo" | "fantasma";
export type TamanhoBotao = "pequeno" | "medio" | "grande" | "padrao" | "sm";

export interface BotaoProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: VarianteBotao;
  tamanho?: TamanhoBotao;
  carregando?: boolean;
  icone?: ReactNode;
  children: ReactNode;
}

export function Botao({
  variante = "secundario",
  tamanho = "medio",
  carregando = false,
  icone,
  type = "button",
  className = "",
  disabled,
  children,
  ...resto
}: BotaoProps) {
  const varClasse =
    variante === "fantasma" || variante === "terciario"
      ? "btn-terciario"
      : variante !== "secundario"
        ? `btn-${variante}`
        : "";
  const tamClasse =
    tamanho === "sm" || tamanho === "pequeno" ? "btn-sm" : tamanho === "grande" ? "btn-lg" : "";

  const classes = ["btn", varClasse, tamClasse, className].filter(Boolean).join(" ");

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || carregando}
      aria-busy={carregando || undefined}
      {...resto}
    >
      {icone ? <span aria-hidden="true">{icone}</span> : null}
      <span>{children}</span>
    </button>
  );
}
