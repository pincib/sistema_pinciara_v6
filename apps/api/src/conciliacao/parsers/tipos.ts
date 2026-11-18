export interface RegistroExtratoParseado {
  linha_numero: number;
  tipo_ocorrencia: string;
  candidata_baixa: boolean;
  nosso_numero: string | null;
  seu_numero: string | null;
  data_ocorrencia: string | null;
  data_credito: string | null;
  valor_centavos: bigint;
  documento_ref: string | null;
  descricao: string | null;
  bruto: string;
}

export const OCORRENCIAS_LIQUIDACAO_CNAB = new Set(["06", "15", "17"]);

export function parsearDataDdMmYyyy(valor: string): string | null {
  const limpo = valor.trim();
  if (!/^\d{8}$/.test(limpo) || limpo === "00000000") {
    return null;
  }
  const dd = limpo.slice(0, 2);
  const mm = limpo.slice(2, 4);
  const yyyy = limpo.slice(4, 8);
  return `${yyyy}-${mm}-${dd}`;
}

export function parsearDataDdMmYy(valor: string): string | null {
  const limpo = valor.trim();
  if (!/^\d{6}$/.test(limpo) || limpo === "000000") {
    return null;
  }
  const dd = limpo.slice(0, 2);
  const mm = limpo.slice(2, 4);
  const yy = limpo.slice(4, 6);
  return `20${yy}-${mm}-${dd}`;
}

export function parsearCentavosInteiros(digitos: string): bigint {
  const limpo = digitos.trim();
  if (!/^\d+$/.test(limpo)) {
    return 0n;
  }
  return BigInt(limpo);
}
