export interface SequenciaTabela {
  prefixo: string;
  proximo: number;
}

export interface BancoDados {
  sequencias: SequenciaTabela;
}
