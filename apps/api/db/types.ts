export interface SequenciaTabela {
  prefixo: string;
  proximo: number;
}

export interface ModulosAtivosTabela {
  nome: string;
  ativo: boolean;
  ativado_em: Date | null;
  desativado_em: Date | null;
}

export interface BancoDados {
  sequencias: SequenciaTabela;
  modulos_ativos: ModulosAtivosTabela;
}
