import { Inject, Injectable } from "@nestjs/common";
import { DominioErro, formatarReais } from "@pinciara/shared";
import type { Kysely } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { calcularAluguelProRataCompetencia } from "../financeiro/cobrancas/pro-rata.js";
import { calcularEncargos } from "../financeiro/encargos.js";
import { IrrfService } from "../financeiro/irrf/irrf.service.js";
import { calcularDistribuicaoRepasse } from "../financeiro/repasse/regra-base.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";
import { RELOGIO_TOKEN, type Relogio } from "../shared-kernel/relogio.js";
import { BLOCOS_GUIA_AJUDA, GLOSSARIO_AJUDA } from "./ajuda.conteudo.js";

const FORMATO_BLOCO_VALIDO = /^[a-z0-9_-]{2,80}$/;

@Injectable()
export class AjudaService {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(IrrfService) private readonly irrf: IrrfService,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
  ) {}

  private exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new DominioErro("ERRO_INTERNO", "Banco de dados indisponível");
    }
    return this.db;
  }

  async obterGuia(usuarioId: number) {
    const db = this.exigirBanco();
    const marcas = await db
      .selectFrom("ajuda_marcas")
      .select(["bloco", "visto_em"])
      .where("usuario_id", "=", usuarioId)
      .execute();

    const mapaMarcas = new Map(marcas.map((m) => [m.bloco, m.visto_em.toISOString()]));

    const entradas = {
      aluguel_mensal_centavos: "1000000",
      inicio_contrato: "2026-11-16",
      fim_contrato: "2027-11-15",
      competencia: "2026-11",
      condominio_nao_repassavel_centavos: "60000",
      taxa_adm_pb: 1000,
      vencimento: "2026-11-20",
      data_pagamento: "2026-11-25",
      proprietarios: [
        { pessoa_id: 1, nome: "Proprietário PF (60%)", tipo_pessoa: "PF" as const, cota_pb: 6000 },
        { pessoa_id: 2, nome: "Proprietário PJ (40%)", tipo_pessoa: "PJ" as const, cota_pb: 4000 },
      ],
    };

    const aluguelMensal = BigInt(entradas.aluguel_mensal_centavos);
    const condominio = BigInt(entradas.condominio_nao_repassavel_centavos);
    const proRata = calcularAluguelProRataCompetencia({
      aluguelCentavos: aluguelMensal,
      inicioContratoIso: entradas.inicio_contrato,
      fimContratoIso: entradas.fim_contrato,
      competencia: entradas.competencia,
    });
    const aluguelProRata = proRata?.valorCentavos ?? aluguelMensal;
    const valorNominal = aluguelProRata + condominio;

    const encargos = calcularEncargos({
      valorNominalCentavos: valorNominal,
      vencimentoEfetivoIso: entradas.vencimento,
      dataPagamentoIso: entradas.data_pagamento,
    });

    const repasse = calcularDistribuicaoRepasse({
      itens: [
        { tipo: "aluguel", valor_centavos: aluguelProRata, repassavel: true },
        { tipo: "condominio", valor_centavos: condominio, repassavel: false },
      ],
      multaCentavos: encargos.multaCentavos,
      jurosCentavos: encargos.jurosCentavos,
      taxaAdmPb: entradas.taxa_adm_pb,
      proprietarios: entradas.proprietarios.map((p) => ({
        pessoa_id: p.pessoa_id,
        cota_pb: p.cota_pb,
      })),
    });

    const parcelasComIrrf = await Promise.all(
      repasse.parcelas.map(async (parcela, idx) => {
        const dono = entradas.proprietarios[idx];
        const tipoPessoa = dono?.tipo_pessoa ?? "PJ";
        const baseIrrf =
          parcela.baseCentavos > parcela.taxaAdministracaoCentavos
            ? parcela.baseCentavos - parcela.taxaAdministracaoCentavos
            : 0n;
        const irrfCalc = await this.irrf.calcularIrrf({
          baseCalculoCentavos: baseIrrf,
          tipoPessoa,
          dataPagamentoIso: entradas.data_pagamento,
        });
        const liquido =
          parcela.baseCentavos - parcela.taxaAdministracaoCentavos - irrfCalc.irrfCentavos;
        return {
          pessoa_id: parcela.pessoa_id,
          nome: dono?.nome ?? `Proprietário #${parcela.pessoa_id}`,
          tipo_pessoa: tipoPessoa,
          cota_pb: parcela.cota_pb,
          base_centavos: parcela.baseCentavos.toString(),
          base_formatada: formatarReais(parcela.baseCentavos),
          taxa_adm_centavos: parcela.taxaAdministracaoCentavos.toString(),
          taxa_adm_formatada: formatarReais(parcela.taxaAdministracaoCentavos),
          irrf_centavos: irrfCalc.irrfCentavos.toString(),
          irrf_formatado: formatarReais(irrfCalc.irrfCentavos),
          liquido_centavos: liquido.toString(),
          liquido_formatado: formatarReais(liquido),
        };
      }),
    );

    return {
      blocos: BLOCOS_GUIA_AJUDA.map((b) => ({
        ...b,
        visto: mapaMarcas.has(b.bloco),
        visto_em: mapaMarcas.get(b.bloco) ?? null,
      })),
      glossario: GLOSSARIO_AJUDA,
      exemplo_numerico: {
        entradas,
        cobranca: {
          dias_vigencia: proRata?.diasVigencia ?? 30,
          dias_mes: proRata?.diasMes ?? 30,
          aluguel_pro_rata_centavos: aluguelProRata.toString(),
          aluguel_pro_rata_formatado: formatarReais(aluguelProRata),
          condominio_centavos: condominio.toString(),
          valor_nominal_centavos: valorNominal.toString(),
          valor_nominal_formatado: formatarReais(valorNominal),
        },
        baixa: {
          dias_atraso: encargos.diasAtraso,
          multa_centavos: encargos.multaCentavos.toString(),
          multa_formatada: formatarReais(encargos.multaCentavos),
          juros_centavos: encargos.jurosCentavos.toString(),
          juros_formatado: formatarReais(encargos.jurosCentavos),
          total_pago_centavos: encargos.totalDevidoCentavos.toString(),
          total_pago_formatado: formatarReais(encargos.totalDevidoCentavos),
        },
        repasse: {
          base_total_centavos: repasse.baseTotalCentavos.toString(),
          base_total_formatada: formatarReais(repasse.baseTotalCentavos),
          taxa_adm_total_centavos: repasse.taxaAdmTotalCentavos.toString(),
          taxa_adm_total_formatada: formatarReais(repasse.taxaAdmTotalCentavos),
          parcelas: parcelasComIrrf,
        },
      },
    };
  }

  async marcarBlocoVisto(usuarioId: number, blocoBruto: string) {
    const bloco = blocoBruto.trim();
    if (!FORMATO_BLOCO_VALIDO.test(bloco)) {
      throw new DominioErro("VALIDACAO", "Identificador de bloco de ajuda inválido", {
        campos: { bloco: "Use de 2 a 80 caracteres alfanuméricos, _ ou -" },
      });
    }

    const db = this.exigirBanco();
    const agora = this.relogio.agora();
    const salvo = await db
      .insertInto("ajuda_marcas")
      .values({ usuario_id: usuarioId, bloco, visto_em: agora })
      .onConflict((oc) => oc.columns(["usuario_id", "bloco"]).doUpdateSet({ visto_em: agora }))
      .returningAll()
      .executeTakeFirstOrThrow();

    return {
      usuario_id: salvo.usuario_id,
      bloco: salvo.bloco,
      visto_em: salvo.visto_em.toISOString(),
    };
  }
}
