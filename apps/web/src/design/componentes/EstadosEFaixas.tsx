import { AlertCircle, AlertTriangle, Inbox, Lock, PlugZap, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { Botao } from "./Botao.js";
import { SeloStatus } from "./SeloStatus.js";

export interface FaixaDesligadoProps {
  titulo: string;
  motivo: string;
  acao?: ReactNode;
}

export function FaixaDesligado({ titulo, motivo, acao }: FaixaDesligadoProps) {
  return (
    <aside className="faixa" aria-label={titulo}>
      <div className="faixa-esquerda">
        <PlugZap size={18} aria-hidden="true" />
        <SeloStatus tom="neutro" texto="Desligado" />
        <div>
          <strong>{titulo}</strong>
          <span className="texto-apoio"> — {motivo}</span>
        </div>
      </div>
      {acao ? <div>{acao}</div> : null}
    </aside>
  );
}

export function FaixaPendencia({ mensagem, acao }: { mensagem: string; acao?: ReactNode }) {
  return (
    <div className="faixa faixa-aviso" role="status">
      <div className="faixa-esquerda">
        <AlertTriangle size={18} aria-hidden="true" />
        <span>{mensagem}</span>
      </div>
      {acao ? <div>{acao}</div> : null}
    </div>
  );
}

export type EstadoTelaProps =
  | { estado: "carregando"; titulo?: string }
  | { estado: "vazio"; titulo?: string; descricao?: string; acao?: ReactNode }
  | { estado: "erro"; titulo?: string; mensagem: string; onTentarNovamente?: () => void }
  | { estado: "sem_permissao"; titulo?: string; explicacao?: string };

export function EstadoTela(props: EstadoTelaProps) {
  if (props.estado === "carregando") {
    return (
      <div className="estado-tela" aria-busy="true">
        <p className="estado-tela-titulo">{props.titulo ?? "Carregando dados..."}</p>
        <div className="esqueleto-bloco esqueleto-pulso" aria-hidden="true" />
        <div className="esqueleto-bloco esqueleto-pulso" aria-hidden="true" />
      </div>
    );
  }

  if (props.estado === "vazio") {
    return (
      <div className="estado-tela">
        <Inbox size={28} aria-hidden="true" />
        <p className="estado-tela-titulo">{props.titulo ?? "Nenhum registro encontrado"}</p>
        {props.descricao ? <p className="texto-apoio">{props.descricao}</p> : null}
        {props.acao ? <div>{props.acao}</div> : null}
      </div>
    );
  }

  if (props.estado === "erro") {
    return (
      <div className="estado-tela faixa-erro" role="alert">
        <AlertCircle size={28} aria-hidden="true" />
        <p className="estado-tela-titulo">{props.titulo ?? "Falha ao carregar"}</p>
        <p className="texto-apoio">{props.mensagem}</p>
        {props.onTentarNovamente ? (
          <Botao
            variante="secundario"
            icone={<RefreshCw size={14} aria-hidden="true" />}
            onClick={props.onTentarNovamente}
          >
            Tentar de novo
          </Botao>
        ) : null}
      </div>
    );
  }

  return (
    <div className="estado-tela">
      <Lock size={28} aria-hidden="true" />
      <p className="estado-tela-titulo">{props.titulo ?? "Acesso restrito para este perfil"}</p>
      <p className="texto-apoio">
        {props.explicacao ??
          "Solicite ao gestor a liberação na matriz de permissões caso precise acessar."}
      </p>
    </div>
  );
}
