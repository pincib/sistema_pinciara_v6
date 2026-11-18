import { Inject, Injectable } from "@nestjs/common";
import {
  type CriarIptuParceladoInput,
  type CriarTributoInput,
  calcularDataVencimentoBase,
  DominioErro,
  extrairCompetencia,
  type FiltroTributosInput,
  parcelar,
  type RelatorioTributosQueryInput,
  somarMesesCompetencia,
} from "@pinciara/shared";
import type { AtorComercial } from "../../comercial/lead.policy.js";
import { AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import {
  type ColunaExportacao,
  gerarCsvExportacao,
} from "../../nucleo/exportacoes/formatadores-exportacao.js";
import { type TributoDto, TributosRepository } from "./tributos.repository.js";

const COLUNAS_CSV_TRIBUTOS: readonly ColunaExportacao[] = [
  { chave: "imovel_codigo", titulo: "Imóvel" },
  { chave: "tipo", titulo: "Tipo" },
  { chave: "exercicio", titulo: "Exercício" },
  { chave: "numero_cota", titulo: "Cota" },
  { chave: "competencia", titulo: "Competência" },
  { chave: "vencimento", titulo: "Vencimento" },
  { chave: "valor_centavos", titulo: "Valor", tipo: "dinheiro" },
  { chave: "pago_em", titulo: "Pago em" },
];

function ehErroUnicidadePostgres(erro: unknown): boolean {
  return (
    typeof erro === "object" &&
    erro !== null &&
    "code" in erro &&
    (erro as { code?: unknown }).code === "23505"
  );
}

@Injectable()
export class TributosService {
  constructor(
    @Inject(TributosRepository) private readonly repo: TributosRepository,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  async listar(filtro: FiltroTributosInput) {
    return this.repo.listar(filtro);
  }

  async criar(dados: CriarTributoInput, ator: AtorComercial = {}): Promise<TributoDto> {
    const db = this.repo.exigirBanco();
    const competencia = dados.competencia ?? extrairCompetencia(dados.vencimento);

    return db.transaction().execute(async (tx) => {
      const imovel = await tx
        .selectFrom("imoveis")
        .select(["id", "codigo"])
        .where("id", "=", dados.imovel_id)
        .where("deletado_em", "is", null)
        .executeTakeFirst();
      if (!imovel) {
        throw new DominioErro("NAO_ENCONTRADO", "Imóvel não encontrado");
      }

      if (dados.comprovante_anexo_id) {
        const anexo = await tx
          .selectFrom("anexos")
          .select("id")
          .where("id", "=", dados.comprovante_anexo_id)
          .where("deletado_em", "is", null)
          .executeTakeFirst();
        if (!anexo) {
          throw new DominioErro("NAO_ENCONTRADO", "Comprovante anexo não encontrado");
        }
      }

      try {
        const row = await tx
          .insertInto("tributos_imovel")
          .values({
            imovel_id: dados.imovel_id,
            tipo: dados.tipo,
            exercicio: dados.exercicio,
            numero_cota: dados.numero_cota,
            competencia,
            valor_centavos: BigInt(dados.valor_centavos),
            vencimento: dados.vencimento,
            pago_em: dados.pago_em ?? null,
            comprovante_anexo_id: dados.comprovante_anexo_id ?? null,
            observacoes: dados.observacoes ?? null,
            criado_por: ator.usuarioId ?? null,
          })
          .returningAll()
          .executeTakeFirstOrThrow();

        await this.auditoria.registrar(tx, {
          usuarioId: ator.usuarioId ?? null,
          ip: ator.ip ?? null,
          acao: "criar",
          entidade: "tributo_imovel",
          entidadeId: String(row.id),
          depois: {
            imovel_id: row.imovel_id,
            tipo: row.tipo,
            exercicio: row.exercicio,
            numero_cota: row.numero_cota,
            valor_centavos: String(row.valor_centavos),
          },
        });

        return {
          id: row.id,
          imovel_id: row.imovel_id,
          imovel_codigo: imovel.codigo,
          tipo: row.tipo,
          exercicio: row.exercicio,
          numero_cota: row.numero_cota,
          competencia: row.competencia,
          valor_centavos: String(row.valor_centavos),
          vencimento: row.vencimento,
          pago_em: row.pago_em,
          comprovante_anexo_id: row.comprovante_anexo_id,
          observacoes: row.observacoes,
          criado_por: row.criado_por,
          criado_em: row.criado_em.toISOString(),
          atualizado_em: row.atualizado_em.toISOString(),
        };
      } catch (err) {
        if (ehErroUnicidadePostgres(err)) {
          throw new DominioErro(
            "REGRA_NEGOCIO",
            `Tributo ${dados.tipo} ${dados.exercicio} cota ${dados.numero_cota} já cadastrado para este imóvel`,
          );
        }
        throw err;
      }
    });
  }

  async criarIptuParcelado(
    dados: CriarIptuParceladoInput,
    ator: AtorComercial = {},
  ): Promise<{ cotas: TributoDto[] }> {
    const db = this.repo.exigirBanco();
    const parcelas = parcelar(BigInt(dados.valor_total_centavos), dados.quantidade_cotas);

    return db.transaction().execute(async (tx) => {
      const imovel = await tx
        .selectFrom("imoveis")
        .select(["id", "codigo"])
        .where("id", "=", dados.imovel_id)
        .where("deletado_em", "is", null)
        .executeTakeFirst();
      if (!imovel) {
        throw new DominioErro("NAO_ENCONTRADO", "Imóvel não encontrado");
      }

      const cotas: TributoDto[] = [];
      for (let i = 0; i < parcelas.length; i += 1) {
        const valor = parcelas[i];
        if (valor === undefined || valor <= 0n) {
          throw new DominioErro(
            "REGRA_NEGOCIO",
            "Valor total insuficiente para gerar todas as cotas positivas",
          );
        }
        const numeroCota = i + 1;
        const competencia = somarMesesCompetencia(dados.competencia_inicial, i);
        const vencimento = calcularDataVencimentoBase(competencia, dados.dia_vencimento);

        try {
          const row = await tx
            .insertInto("tributos_imovel")
            .values({
              imovel_id: dados.imovel_id,
              tipo: "iptu",
              exercicio: dados.exercicio,
              numero_cota: numeroCota,
              competencia,
              valor_centavos: valor,
              vencimento,
              pago_em: null,
              comprovante_anexo_id: null,
              observacoes: dados.observacoes ?? null,
              criado_por: ator.usuarioId ?? null,
            })
            .returningAll()
            .executeTakeFirstOrThrow();

          cotas.push({
            id: row.id,
            imovel_id: row.imovel_id,
            imovel_codigo: imovel.codigo,
            tipo: row.tipo,
            exercicio: row.exercicio,
            numero_cota: row.numero_cota,
            competencia: row.competencia,
            valor_centavos: String(row.valor_centavos),
            vencimento: row.vencimento,
            pago_em: row.pago_em,
            comprovante_anexo_id: row.comprovante_anexo_id,
            observacoes: row.observacoes,
            criado_por: row.criado_por,
            criado_em: row.criado_em.toISOString(),
            atualizado_em: row.atualizado_em.toISOString(),
          });
        } catch (err) {
          if (ehErroUnicidadePostgres(err)) {
            throw new DominioErro(
              "REGRA_NEGOCIO",
              `IPTU ${dados.exercicio} cota ${numeroCota} já cadastrado para este imóvel`,
            );
          }
          throw err;
        }
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "tributo_imovel",
        entidadeId: `iptu:${dados.imovel_id}:${dados.exercicio}`,
        depois: {
          imovel_id: dados.imovel_id,
          exercicio: dados.exercicio,
          quantidade_cotas: dados.quantidade_cotas,
          valor_total_centavos: dados.valor_total_centavos,
        },
      });

      return { cotas };
    });
  }

  async gerarRelatorioCsv(filtro: RelatorioTributosQueryInput): Promise<Buffer> {
    const linhas = await this.repo.listarParaRelatorio(filtro);
    return gerarCsvExportacao(
      COLUNAS_CSV_TRIBUTOS,
      linhas.map((l) => ({ ...l })),
    );
  }
}
