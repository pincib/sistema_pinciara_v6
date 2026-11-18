import { DominioErro, type EtapaFunil } from "@pinciara/shared";

export const TRANSICOES_FUNIL: Record<EtapaFunil, readonly EtapaFunil[]> = {
  novo: ["contato", "perdido"],
  contato: ["visita", "perdido"],
  visita: ["proposta", "perdido"],
  proposta: ["negociacao", "perdido"],
  negociacao: ["ganho", "perdido"],
  ganho: ["negociacao"],
  perdido: ["novo", "contato", "visita"],
};

export function transicaoFunilPermitida(de: EtapaFunil, para: EtapaFunil): boolean {
  return TRANSICOES_FUNIL[de].includes(para);
}

export function validarTransicaoFunil(de: EtapaFunil, para: EtapaFunil): void {
  if (!transicaoFunilPermitida(de, para)) {
    throw new DominioErro("REGRA_NEGOCIO", `Transição inválida no funil: ${de} → ${para}`);
  }
}
