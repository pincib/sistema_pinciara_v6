import { Inject, Injectable } from "@nestjs/common";
import {
  arredondarMeioCentavoParaCima,
  type CriarVigenciaIrrfInput,
  DominioErro,
  type FiltroIrrfQueryInput,
} from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { type AtorAuditoria, AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface FaixaIrrfDto {
  vigencia_inicio: string;
  faixa: number;
  limite_inferior_centavos: string;
  limite_superior_centavos: string | null;
  aliquota_pb: number;
  deducao_centavos: string;
}

export interface ResultadoCalculoIrrf {
  irrfCentavos: bigint;
  aliquotaPb: number;
  deducaoCentavos: bigint;
  vigenciaInicio: string | null;
}

export const AVISO_VALIDACAO_IRRF =
  "Tabela vigência 2024-02-01 importada da v5 — a validar com o contador (P2)";

@Injectable()
export class IrrfService {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados>,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  async calcularIrrf(params: {
    baseCalculoCentavos: bigint;
    tipoPessoa: "PF" | "PJ";
    dataPagamentoIso: string;
    conn?: Kysely<BancoDados> | Transaction<BancoDados> | undefined;
  }): Promise<ResultadoCalculoIrrf> {
    if (params.tipoPessoa === "PJ") {
      return {
        irrfCentavos: 0n,
        aliquotaPb: 0,
        deducaoCentavos: 0n,
        vigenciaInicio: null,
      };
    }

    const conn = params.conn ?? this.db;
    const vigenciaRow = await conn
      .selectFrom("irrf_faixas")
      .select(sql<string>`MAX(vigencia_inicio)::text`.as("vigencia"))
      .where("vigencia_inicio", "<=", params.dataPagamentoIso)
      .executeTakeFirst();

    const vigenciaInicio = vigenciaRow?.vigencia ?? null;
    if (!vigenciaInicio) {
      throw new DominioErro(
        "REGRA_NEGOCIO",
        `IRRF_SEM_VIGENCIA: nenhuma tabela de IRRF vigente em ${params.dataPagamentoIso}`,
        {
          detalhes: {
            subcodigo: "IRRF_SEM_VIGENCIA",
            data: params.dataPagamentoIso,
          },
        },
      );
    }

    const faixas = await conn
      .selectFrom("irrf_faixas")
      .selectAll()
      .where("vigencia_inicio", "=", vigenciaInicio)
      .orderBy("faixa", "asc")
      .execute();

    const faixaAplicavel = faixas.find((f) => {
      const inf = BigInt(f.limite_inferior_centavos);
      const sup = f.limite_superior_centavos !== null ? BigInt(f.limite_superior_centavos) : null;
      return (
        params.baseCalculoCentavos >= inf && (sup === null || params.baseCalculoCentavos <= sup)
      );
    });

    if (!faixaAplicavel) {
      throw new DominioErro(
        "REGRA_NEGOCIO",
        "IRRF_SEM_FAIXA: nenhuma faixa aplicável à base de cálculo na vigência selecionada",
      );
    }

    const aliquotaPb = faixaAplicavel.aliquota_pb;
    const deducaoCentavos = BigInt(faixaAplicavel.deducao_centavos);
    const impostoBruto = arredondarMeioCentavoParaCima(
      params.baseCalculoCentavos * BigInt(aliquotaPb),
      10_000n,
    );
    const impostoLiquido = impostoBruto - deducaoCentavos;

    return {
      irrfCentavos: impostoLiquido > 0n ? impostoLiquido : 0n,
      aliquotaPb,
      deducaoCentavos,
      vigenciaInicio,
    };
  }

  async listar(filtro: FiltroIrrfQueryInput): Promise<{
    aviso_validacao: string;
    vigencias: string[];
    dados: FaixaIrrfDto[];
  }> {
    const vigRows = await this.db
      .selectFrom("irrf_faixas")
      .select("vigencia_inicio")
      .distinct()
      .orderBy("vigencia_inicio", "desc")
      .execute();

    let q = this.db
      .selectFrom("irrf_faixas")
      .selectAll()
      .orderBy("vigencia_inicio", "desc")
      .orderBy("faixa", "asc");
    if (filtro.vigencia_inicio) {
      q = q.where("vigencia_inicio", "=", filtro.vigencia_inicio);
    }
    const rows = await q.execute();

    return {
      aviso_validacao: AVISO_VALIDACAO_IRRF,
      vigencias: vigRows.map((v) => v.vigencia_inicio),
      dados: rows.map((r) => ({
        vigencia_inicio: r.vigencia_inicio,
        faixa: r.faixa,
        limite_inferior_centavos: r.limite_inferior_centavos.toString(),
        limite_superior_centavos:
          r.limite_superior_centavos !== null ? r.limite_superior_centavos.toString() : null,
        aliquota_pb: r.aliquota_pb,
        deducao_centavos: r.deducao_centavos.toString(),
      })),
    };
  }

  async criarVigencia(
    dados: CriarVigenciaIrrfInput,
    ator: AtorAuditoria,
  ): Promise<{
    vigencia_inicio: string;
    faixas: FaixaIrrfDto[];
  }> {
    return this.db.transaction().execute(async (tx) => {
      const existente = await tx
        .selectFrom("irrf_faixas")
        .select("faixa")
        .where("vigencia_inicio", "=", dados.vigencia_inicio)
        .limit(1)
        .executeTakeFirst();

      if (existente) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Vigência ${dados.vigencia_inicio} já existe; cadastre uma nova data sem alterar históricos`,
        );
      }

      const inseridas = await tx
        .insertInto("irrf_faixas")
        .values(
          dados.faixas.map((f, idx) => ({
            vigencia_inicio: dados.vigencia_inicio,
            faixa: idx + 1,
            limite_inferior_centavos: f.limite_inferior_centavos,
            limite_superior_centavos: f.limite_superior_centavos,
            aliquota_pb: f.aliquota_pb,
            deducao_centavos: f.deducao_centavos,
          })),
        )
        .returningAll()
        .execute();

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId,
        ip: ator.ip,
        acao: "criar",
        entidade: "irrf_vigencia",
        entidadeId: dados.vigencia_inicio,
        depois: {
          vigencia_inicio: dados.vigencia_inicio,
          quantidade_faixas: inseridas.length,
        },
      });

      return {
        vigencia_inicio: dados.vigencia_inicio,
        faixas: inseridas.map((r) => ({
          vigencia_inicio: r.vigencia_inicio,
          faixa: r.faixa,
          limite_inferior_centavos: r.limite_inferior_centavos.toString(),
          limite_superior_centavos:
            r.limite_superior_centavos !== null ? r.limite_superior_centavos.toString() : null,
          aliquota_pb: r.aliquota_pb,
          deducao_centavos: r.deducao_centavos.toString(),
        })),
      };
    });
  }
}
