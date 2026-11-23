import type { FormEvent, ReactNode } from "react";
import { useId } from "react";
import { Botao } from "./Botao.js";

export interface SecaoIndiceForm {
  id: string;
  titulo: string;
}

export interface FormGradeProps {
  ariaLabel: string;
  secoesIndice?: readonly SecaoIndiceForm[];
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  onCancelar?: () => void;
  textoSalvar?: string;
  salvando?: boolean;
  ocultarSalvar?: boolean;
  children: ReactNode;
}

export function FormGrade({
  ariaLabel,
  secoesIndice,
  onSubmit,
  onCancelar,
  textoSalvar = "Salvar alterações",
  salvando = false,
  ocultarSalvar = false,
  children,
}: FormGradeProps) {
  const temIndice = Boolean(secoesIndice && secoesIndice.length > 0);
  const corpo = (
    <form aria-label={ariaLabel} onSubmit={onSubmit} noValidate>
      {children}
      <div className="form-barra-fixa">
        {onCancelar ? (
          <Botao variante="secundario" onClick={onCancelar} disabled={salvando}>
            Cancelar
          </Botao>
        ) : null}
        {!ocultarSalvar ? (
          <Botao type="submit" variante="primario" disabled={salvando}>
            {salvando ? "Salvando..." : textoSalvar}
          </Botao>
        ) : null}
      </div>
    </form>
  );

  if (!temIndice || !secoesIndice) {
    return corpo;
  }

  return (
    <div className="form-layout-com-indice">
      <nav className="form-indice" aria-label="Seções do formulário">
        <strong style={{ fontSize: 13 }}>Seções</strong>
        <ul>
          {secoesIndice.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`}>{s.titulo}</a>
            </li>
          ))}
        </ul>
      </nav>
      <div>{corpo}</div>
    </div>
  );
}

export function FormSecao({
  id,
  titulo,
  colunas = 2,
  children,
}: {
  id?: string;
  titulo: string;
  colunas?: 1 | 2 | 3 | 4;
  children: ReactNode;
}) {
  return (
    <section id={id} className="form-secao" aria-labelledby={id ? `${id}-titulo` : undefined}>
      <h2 id={id ? `${id}-titulo` : undefined} className="form-secao-titulo">
        {titulo}
      </h2>
      <div className={`form-grade form-grade-${colunas}`}>{children}</div>
    </section>
  );
}

export interface CampoFormProps {
  rotulo: string;
  obrigatorio?: boolean;
  ajuda?: string;
  erro?: string | undefined;
  linhaCheia?: boolean;
  renderControle: (props: {
    id: string;
    ariaDescribedBy: string | undefined;
    ariaInvalid: boolean;
    required: boolean;
  }) => ReactNode;
}

export function CampoForm({
  rotulo,
  obrigatorio = false,
  ajuda,
  erro,
  linhaCheia = false,
  renderControle,
}: CampoFormProps) {
  const id = useId();
  const ajudaId = ajuda ? `${id}-ajuda` : undefined;
  const erroId = erro ? `${id}-erro` : undefined;
  const describedBy = [ajudaId, erroId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={linhaCheia ? "campo-grupo campo-linha-cheia" : "campo-grupo"}>
      <label htmlFor={id} className="campo-rotulo">
        {rotulo}
        {obrigatorio ? (
          <span className="campo-obrigatorio" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {renderControle({
        id,
        ariaDescribedBy: describedBy,
        ariaInvalid: Boolean(erro),
        required: obrigatorio,
      })}
      {ajuda ? (
        <span id={ajudaId} className="campo-ajuda">
          {ajuda}
        </span>
      ) : null}
      {erro ? (
        <span id={erroId} className="campo-erro" role="alert">
          {erro}
        </span>
      ) : null}
    </div>
  );
}
