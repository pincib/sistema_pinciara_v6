import { Inject, Injectable } from "@nestjs/common";
import { DominioErro, somarDias } from "@pinciara/shared";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { ModulosRegistryService } from "../nucleo/modulos.registry.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";
import { calcularPontosBase, type PeriodoResolvido } from "./periodo.helper.js";

@Injectable()
export class IndicadorAdministrativoService {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(ModulosRegistryService) private readonly modulos: ModulosRegistryService,
  ) {}

  private exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new DominioErro("ERRO_INTERNO", "Banco de dados indisponível");
    }
    return this.db;
  }

  async calcular(periodo: PeriodoResolvido) {
    const db = this.exigirBanco();
    const hoje = periodo.referencia;
    const daqui30d = somarDias(hoje, 30);
    const daqui60d = somarDias(hoje, 60);

    const [contratosAtivo, operacoesAtivo] = await Promise.all([
      this.modulos.estaAtivo("contratos"),
      this.modulos.estaAtivo("operacoes"),
    ]);

    const [imoveisRes, contratosRes, operacoesRes, pessoasRes] = await Promise.all([
      sql<{
        total: number;
        locados: number;
        disponiveis: number;
        pendentes: number;
      }>`
        SELECT
          count(*) FILTER (WHERE deletado_em IS NULL AND pendente = false)::int AS total,
          count(*) FILTER (
            WHERE deletado_em IS NULL AND pendente = false AND locado = true
          )::int AS locados,
          count(*) FILTER (
            WHERE deletado_em IS NULL AND pendente = false AND locado = false
          )::int AS disponiveis,
          count(*) FILTER (WHERE deletado_em IS NULL AND pendente = true)::int AS pendentes
        FROM public.imoveis
      `.execute(db),

      contratosAtivo
        ? sql<{ ativos: number; a_reajustar: number }>`
            SELECT
              count(*) FILTER (WHERE deletado_em IS NULL AND status = 'ativo')::int AS ativos,
              count(*) FILTER (
                WHERE deletado_em IS NULL
                  AND status IN ('ativo', 'em_renovacao')
                  AND fim >= ${hoje}
                  AND fim <= ${daqui60d}
              )::int AS a_reajustar
            FROM public.contratos
          `.execute(db)
        : Promise.resolve({ rows: [{ ativos: 0, a_reajustar: 0 }] }),

      operacoesAtivo
        ? sql<{
            manutencoes_abertas: number;
            manutencoes_recorrentes: number;
            vistorias_abertas: number;
            seguros_a_vencer: number;
          }>`
            SELECT
              (
                SELECT count(*)::int FROM public.manutencoes
                WHERE deletado_em IS NULL AND estado NOT IN ('concluida', 'cancelada')
              ) AS manutencoes_abertas,
              (
                SELECT count(*)::int FROM public.manutencoes
                WHERE deletado_em IS NULL AND recorrente = true
              ) AS manutencoes_recorrentes,
              (
                SELECT count(*)::int FROM public.vistorias
                WHERE deletado_em IS NULL AND estado IN ('rascunho', 'emitida', 'contestada')
              ) AS vistorias_abertas,
              (
                SELECT count(*)::int FROM public.seguros
                WHERE deletado_em IS NULL
                  AND estado <> 'cancelado'
                  AND vigencia_fim >= ${hoje}
                  AND vigencia_fim <= ${daqui30d}
              ) AS seguros_a_vencer
          `.execute(db)
        : Promise.resolve({
            rows: [
              {
                manutencoes_abertas: 0,
                manutencoes_recorrentes: 0,
                vistorias_abertas: 0,
                seguros_a_vencer: 0,
              },
            ],
          }),

      sql<{ pendentes: number }>`
        SELECT count(*) FILTER (WHERE deletado_em IS NULL AND pendente = true)::int AS pendentes
        FROM public.pessoas
      `.execute(db),
    ]);

    const im = imoveisRes.rows[0];
    const ct = contratosRes.rows[0];
    const op = operacoesRes.rows[0];
    const pes = pessoasRes.rows[0];

    const totalImoveis = im?.total ?? 0;
    const locados = im?.locados ?? 0;
    const disponiveis = im?.disponiveis ?? 0;
    const ocupacaoPb = calcularPontosBase(BigInt(locados), BigInt(totalImoveis));

    const total = {
      imoveis_total: totalImoveis,
      imoveis_locados: locados,
      imoveis_disponiveis: disponiveis,
      imoveis_pendentes: im?.pendentes ?? 0,
      pessoas_pendentes: pes?.pendentes ?? 0,
      taxa_ocupacao_pb: ocupacaoPb,
      contratos_ativos: ct?.ativos ?? 0,
      contratos_a_vencer_60d: ct?.a_reajustar ?? 0,
      manutencoes_abertas: op?.manutencoes_abertas ?? 0,
      manutencoes_recorrentes: op?.manutencoes_recorrentes ?? 0,
      vistorias_abertas: op?.vistorias_abertas ?? 0,
      seguros_a_vencer_30d: op?.seguros_a_vencer ?? 0,
    };

    const categorias = ["Locados", "Disponíveis", "Pendentes"];
    const series = [{ nome: "Imóveis", dados: [locados, disponiveis, im?.pendentes ?? 0] }];

    return {
      series,
      categorias,
      total,
      periodo: {
        tipo: periodo.tipo,
        inicio: periodo.inicio,
        fim: periodo.fim,
      },
    };
  }
}
