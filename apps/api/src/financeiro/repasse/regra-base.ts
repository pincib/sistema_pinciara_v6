import { arredondarMeioCentavoParaCima, dividirPorCotas } from "@pinciara/shared";

export interface ItemCobrancaRepasse {
  tipo: string;
  valor_centavos: bigint;
  repassavel: boolean;
}

export interface ProprietarioCota {
  pessoa_id: number;
  cota_pb: number;
}

export interface ParcelaDistribuidaRepasse {
  pessoa_id: number;
  cota_pb: number;
  baseCentavos: bigint;
  taxaAdministracaoCentavos: bigint;
}

export interface ResultadoDistribuicaoRepasse {
  aluguelCentavos: bigint;
  baseTotalCentavos: bigint;
  taxaAdmTotalCentavos: bigint;
  parcelas: ParcelaDistribuidaRepasse[];
}

/**
 * Regra única P1/P12 para base e taxa de administração do repasse:
 * - P1 (03 §12): base = rubricas repassáveis (aluguel + repassáveis) + multa + juros;
 *   rubricas não repassáveis (condomínio, IPTU etc.) e excedente de baixa (C2) ficam fora.
 * - Taxa de administração incide somente sobre o aluguel (não incide sobre multa nem juros).
 * - P12: sem taxa mínima de administração.
 * - Rateio entre proprietários via maior resto (dividirPorCotas), garantindo soma exata ao centavo.
 */
export function calcularDistribuicaoRepasse(params: {
  itens: readonly ItemCobrancaRepasse[];
  multaCentavos: bigint;
  jurosCentavos: bigint;
  taxaAdmPb: number;
  proprietarios: readonly ProprietarioCota[];
}): ResultadoDistribuicaoRepasse {
  let aluguelCentavos = 0n;
  let somaRepassaveis = 0n;

  for (const item of params.itens) {
    if (item.tipo === "aluguel") {
      aluguelCentavos += item.valor_centavos;
    }
    if (item.repassavel) {
      somaRepassaveis += item.valor_centavos;
    }
  }

  const baseBruta = somaRepassaveis + params.multaCentavos + params.jurosCentavos;
  const baseTotalCentavos = baseBruta > 0n ? baseBruta : 0n;
  const aluguelPositivo = aluguelCentavos > 0n ? aluguelCentavos : 0n;

  let taxaAdmTotalCentavos = arredondarMeioCentavoParaCima(
    aluguelPositivo * BigInt(params.taxaAdmPb),
    10_000n,
  );
  if (taxaAdmTotalCentavos > baseTotalCentavos) {
    taxaAdmTotalCentavos = baseTotalCentavos;
  }

  const cotas = params.proprietarios.map((p) => p.cota_pb);
  const basesPorDono = dividirPorCotas(baseTotalCentavos, cotas);
  const taxasPorDono = dividirPorCotas(taxaAdmTotalCentavos, cotas);

  const parcelas = params.proprietarios.map((dono, idx) => ({
    pessoa_id: dono.pessoa_id,
    cota_pb: dono.cota_pb,
    baseCentavos: basesPorDono[idx] ?? 0n,
    taxaAdministracaoCentavos: taxasPorDono[idx] ?? 0n,
  }));

  return {
    aluguelCentavos: aluguelPositivo,
    baseTotalCentavos,
    taxaAdmTotalCentavos,
    parcelas,
  };
}
