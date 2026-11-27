import { createHash } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import {
  DominioErro,
  dataHojeSaoPaulo,
  type EnviarArquivoBancarioInput,
  type FiltroConciliacaoItensInput,
  type FormatoArquivoBancario,
  type StatusConciliacaoItem,
} from "@pinciara/shared";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { BaixasService } from "../financeiro/baixas/baixas.service.js";
import { type AtorAuditoria, AuditoriaService } from "../nucleo/auditoria/auditoria.service.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";
import { RELOGIO_TOKEN, type Relogio } from "../shared-kernel/relogio.js";
import { parsearCnab240 } from "./parsers/cnab240.js";
import { parsearCnab400 } from "./parsers/cnab400.js";
import { parsearOfx } from "./parsers/ofx.js";
import type { RegistroExtratoParseado } from "./parsers/tipos.js";

function detectarFormato(nomeArquivo: string, conteudo: string): FormatoArquivoBancario {
  const upper = conteudo.toUpperCase();
  if (
    upper.includes("<OFX>") ||
    upper.includes("OFXHEADER") ||
    nomeArquivo.toLowerCase().endsWith(".ofx")
  ) {
    return "ofx";
  }
  const primeiraLinha = conteudo.split(/\r?\n/).find((l) => l.trim().length > 0) ?? "";
  if (primeiraLinha.length >= 380) {
    return "cnab400";
  }
  return "cnab240";
}

function executarParser(
  formato: FormatoArquivoBancario,
  conteudo: string,
): RegistroExtratoParseado[] {
  switch (formato) {
    case "cnab240":
      return parsearCnab240(conteudo);
    case "cnab400":
      return parsearCnab400(conteudo);
    case "ofx":
      return parsearOfx(conteudo);
  }
}

@Injectable()
export class ConciliacaoService {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados>,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
    @Inject(BaixasService) private readonly baixasService: BaixasService,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  private async localizarCobranca(item: RegistroExtratoParseado) {
    const candidatos = [
      item.seu_numero,
      item.nosso_numero,
      item.documento_ref,
      item.descricao,
    ].filter((v): v is string => Boolean(v && v.trim().length > 0));

    for (const texto of candidatos) {
      const m = texto.match(/\bCOB[-_]?(\d+)\b/i);
      if (m?.[1]) {
        const cobId = Number.parseInt(m[1], 10);
        const cb = await this.db
          .selectFrom("cobrancas")
          .select(["id", "competencia", "status", "valor_nominal_centavos"])
          .where("id", "=", cobId)
          .executeTakeFirst();
        if (cb) return cb;
      }
    }

    for (const texto of [item.seu_numero, item.nosso_numero]) {
      if (texto && /^\d+$/.test(texto.trim())) {
        const cobId = Number.parseInt(texto.trim(), 10);
        if (Number.isSafeInteger(cobId) && cobId > 0 && cobId < 2_000_000_000) {
          const cb = await this.db
            .selectFrom("cobrancas")
            .select(["id", "competencia", "status", "valor_nominal_centavos"])
            .where("id", "=", cobId)
            .executeTakeFirst();
          if (cb) return cb;
        }
      }
    }

    for (const texto of candidatos) {
      const mCt = texto.match(/\b(CT\d{4,})\b/i);
      if (mCt?.[1]) {
        const codigo = mCt[1].toUpperCase();
        const cob = await this.db
          .selectFrom("cobrancas as cb")
          .innerJoin("contratos as c", "c.id", "cb.contrato_id")
          .select(["cb.id", "cb.competencia", "cb.status", "cb.valor_nominal_centavos"])
          .where(sql`upper(c.codigo)`, "=", codigo)
          .where("cb.status", "in", ["aberta", "atrasada"])
          .orderBy("cb.vencimento_efetivo", "asc")
          .limit(1)
          .executeTakeFirst();
        if (cob) return cob;
      }
    }

    return null;
  }

  async listarArquivos() {
    const rows = await this.db
      .selectFrom("arquivos_bancarios")
      .selectAll()
      .orderBy("criado_em", "desc")
      .orderBy("id", "desc")
      .limit(100)
      .execute();

    return {
      dados: rows.map((r) => ({
        ...r,
        criado_em: r.criado_em.toISOString(),
      })),
    };
  }

  async enviarArquivo(dados: EnviarArquivoBancarioInput, ator: AtorAuditoria) {
    const hashSha256 = createHash("sha256").update(dados.conteudo, "utf8").digest("hex");
    const formato = dados.formato ?? detectarFormato(dados.nome_arquivo, dados.conteudo);
    const parseados = executarParser(formato, dados.conteudo);

    if (parseados.length === 0) {
      throw new DominioErro(
        "VALIDACAO",
        `Nenhuma movimentação encontrada no arquivo ${formato.toUpperCase()} enviado`,
      );
    }

    const candidatas = parseados.filter((i) => i.candidata_baixa).length;
    const ignoradas = parseados.length - candidatas;

    const db = this.db;
    const criarArquivo = () =>
      db.transaction().execute(async (tx) => {
        const jaExiste = await tx
          .selectFrom("arquivos_bancarios")
          .select("id")
          .where("hash_sha256", "=", hashSha256)
          .limit(1)
          .executeTakeFirst();

        if (jaExiste) {
          throw new DominioErro(
            "REGRA_NEGOCIO",
            "Arquivo bancário já importado anteriormente (hash SHA-256 duplicado)",
          );
        }

        const criado = await tx
          .insertInto("arquivos_bancarios")
          .values({
            nome_arquivo: dados.nome_arquivo,
            formato,
            hash_sha256: hashSha256,
            banco_codigo: null,
            total_linhas: parseados.length,
            candidatas_baixa: candidatas,
            ignoradas,
            enviado_por: ator.usuarioId ?? null,
          })
          .returningAll()
          .executeTakeFirstOrThrow();

        await this.auditoria.registrar(tx, {
          usuarioId: ator.usuarioId,
          ip: ator.ip,
          acao: "criar",
          entidade: "arquivo_bancario",
          entidadeId: criado.id,
          depois: {
            nome_arquivo: criado.nome_arquivo,
            formato: criado.formato,
            total_linhas: criado.total_linhas,
            candidatas_baixa: criado.candidatas_baixa,
            ignoradas: criado.ignoradas,
          },
        });

        return criado;
      });

    let arquivo: Awaited<ReturnType<typeof criarArquivo>>;
    try {
      arquivo = await criarArquivo();
    } catch (erro: unknown) {
      if (
        typeof erro === "object" &&
        erro !== null &&
        "code" in erro &&
        (erro as { code?: string }).code === "23505"
      ) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Arquivo bancário já importado anteriormente (hash SHA-256 duplicado)",
        );
      }
      throw erro;
    }

    const hojeIso = dataHojeSaoPaulo(this.relogio.agora());
    const itensGravados = [];

    for (const item of parseados) {
      let statusFinal: StatusConciliacaoItem;
      let cobrancaId: number | null = null;
      let baixaId: number | null = null;
      let motivo: string | null = null;

      if (!item.candidata_baixa) {
        statusFinal = "ignorado";
        motivo = `Ocorrência ${item.tipo_ocorrencia} não representa liquidação`;
      } else {
        const cb = await this.localizarCobranca(item);
        if (!cb) {
          statusFinal = "nao_localizado";
          motivo = "Nenhuma cobrança correspondente localizada";
        } else {
          cobrancaId = cb.id;
          if (cb.status === "paga") {
            statusFinal = "duplicado";
            motivo = "Cobrança já se encontra paga";
          } else if (cb.status === "cancelada") {
            statusFinal = "divergente";
            motivo = "Cobrança vinculada está cancelada";
          } else {
            const fechamento = await this.db
              .selectFrom("fechamentos_mes")
              .select("status")
              .where("competencia", "=", cb.competencia)
              .executeTakeFirst();

            if (fechamento?.status === "fechado") {
              statusFinal = "divergente";
              motivo = `Competência ${cb.competencia} está fechada (MES_FECHADO)`;
            } else {
              const dataPag = item.data_ocorrencia ?? item.data_credito ?? hojeIso;
              try {
                const baixa = await this.baixasService.registrarBaixa(
                  cb.id,
                  {
                    data_pagamento: dataPag,
                    valor_pago_centavos: item.valor_centavos.toString(),
                    forma: formato === "ofx" ? "transferencia" : "boleto",
                    observacoes: `Conciliação #${arquivo.id} linha ${item.linha_numero}`,
                  },
                  ator,
                  "conciliacao",
                );
                statusFinal = "liquidado";
                baixaId = baixa.id;
              } catch (erro: unknown) {
                if (erro instanceof DominioErro) {
                  if (erro.detalhes?.subcodigo === "COBRANCA_JA_PAGA") {
                    statusFinal = "duplicado";
                  } else {
                    statusFinal = "divergente";
                  }
                  motivo = erro.message;
                } else {
                  statusFinal = "divergente";
                  motivo = "Erro ao conciliar baixa";
                }
              }
            }
          }
        }
      }

      const salvo = await this.db
        .insertInto("conciliacao_itens")
        .values({
          arquivo_id: arquivo.id,
          linha_numero: item.linha_numero,
          tipo_ocorrencia: item.tipo_ocorrencia,
          nosso_numero: item.nosso_numero,
          seu_numero: item.seu_numero,
          documento_ref: item.documento_ref,
          data_ocorrencia: item.data_ocorrencia,
          data_credito: item.data_credito,
          valor_centavos: item.valor_centavos.toString(),
          status: statusFinal,
          cobranca_id: cobrancaId,
          baixa_id: baixaId,
          motivo_classificacao: motivo,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      itensGravados.push({
        ...salvo,
        valor_centavos: salvo.valor_centavos.toString(),
        resolvido_em: salvo.resolvido_em ? salvo.resolvido_em.toISOString() : null,
        criado_em: salvo.criado_em.toISOString(),
        candidata_baixa: item.candidata_baixa,
      });
    }

    return {
      arquivo: {
        ...arquivo,
        criado_em: arquivo.criado_em.toISOString(),
      },
      itens: itensGravados,
    };
  }

  async listarItens(filtros: FiltroConciliacaoItensInput) {
    const aplicar = <T extends ReturnType<typeof this.db.selectFrom<"conciliacao_itens as ci">>>(
      qb: T,
    ) => {
      let q = qb
        .innerJoin("arquivos_bancarios as ab", "ab.id", "ci.arquivo_id")
        .leftJoin("cobrancas as cb", "cb.id", "ci.cobranca_id");
      if (filtros.arquivoId !== undefined) {
        q = q.where("ci.arquivo_id", "=", filtros.arquivoId);
      }
      if (filtros.status) {
        q = q.where("ci.status", "=", filtros.status);
      }
      return q;
    };

    const [contagem, rows] = await Promise.all([
      aplicar(this.db.selectFrom("conciliacao_itens as ci"))
        .select(sql<number>`count(*)::int`.as("total"))
        .executeTakeFirst(),
      aplicar(this.db.selectFrom("conciliacao_itens as ci"))
        .select([
          "ci.id",
          "ci.arquivo_id",
          "ab.nome_arquivo",
          "ab.formato",
          "ci.linha_numero",
          "ci.tipo_ocorrencia",
          "ci.nosso_numero",
          "ci.seu_numero",
          "ci.documento_ref",
          "ci.data_ocorrencia",
          "ci.data_credito",
          "ci.valor_centavos",
          "ci.status",
          "ci.cobranca_id",
          "cb.competencia as cobranca_competencia",
          "ci.baixa_id",
          "ci.motivo_classificacao",
          "ci.justificativa_resolucao",
          "ci.resolvido_por",
          "ci.resolvido_em",
          "ci.criado_em",
        ])
        .orderBy("ci.id", "desc")
        .limit(filtros.limite)
        .offset((filtros.pagina - 1) * filtros.limite)
        .execute(),
    ]);

    return {
      dados: rows.map((r) => ({
        ...r,
        valor_centavos: r.valor_centavos.toString(),
        resolvido_em: r.resolvido_em ? r.resolvido_em.toISOString() : null,
        criado_em: r.criado_em.toISOString(),
      })),
      pagina: filtros.pagina,
      limite: filtros.limite,
      total: contagem?.total ?? 0,
    };
  }

  async resolverItem(id: number, justificativa: string, ator: AtorAuditoria) {
    return this.db.transaction().execute(async (tx) => {
      const item = await tx
        .selectFrom("conciliacao_itens")
        .selectAll()
        .where("id", "=", id)
        .forUpdate()
        .executeTakeFirst();

      if (!item) {
        throw new DominioErro("NAO_ENCONTRADO", "Item de conciliação não encontrado");
      }

      if (!["nao_localizado", "divergente", "duplicado"].includes(item.status)) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Apenas itens divergentes, duplicados ou não localizados podem ser resolvidos (atual: ${item.status})`,
        );
      }

      const agora = this.relogio.agora();
      const atualizado = await tx
        .updateTable("conciliacao_itens")
        .set({
          status: "resolvido",
          justificativa_resolucao: justificativa,
          resolvido_por: ator.usuarioId ?? null,
          resolvido_em: agora,
        })
        .where("id", "=", id)
        .returningAll()
        .executeTakeFirstOrThrow();

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId,
        ip: ator.ip,
        acao: "alterar",
        entidade: "conciliacao_item",
        entidadeId: id,
        antes: { status: item.status },
        depois: { status: "resolvido", justificativa_resolucao: justificativa },
      });

      return {
        ...atualizado,
        valor_centavos: atualizado.valor_centavos.toString(),
        resolvido_em: atualizado.resolvido_em ? atualizado.resolvido_em.toISOString() : null,
        criado_em: atualizado.criado_em.toISOString(),
      };
    });
  }
}
