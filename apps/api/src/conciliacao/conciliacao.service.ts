import { createHash } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import {
  DominioErro,
  type EnviarArquivoBancarioInput,
  type FormatoArquivoBancario,
} from "@pinciara/shared";
import type { Kysely } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { type AtorAuditoria, AuditoriaService } from "../nucleo/auditoria/auditoria.service.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";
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
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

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

    return this.db.transaction().execute(async (tx) => {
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

      const arquivo = await tx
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
        entidadeId: arquivo.id,
        depois: {
          nome_arquivo: arquivo.nome_arquivo,
          formato: arquivo.formato,
          total_linhas: arquivo.total_linhas,
          candidatas_baixa: arquivo.candidatas_baixa,
          ignoradas: arquivo.ignoradas,
        },
      });

      return {
        arquivo: {
          ...arquivo,
          criado_em: arquivo.criado_em.toISOString(),
        },
        itens: parseados.map((item) => ({
          linha_numero: item.linha_numero,
          tipo_ocorrencia: item.tipo_ocorrencia,
          candidata_baixa: item.candidata_baixa,
          status_inicial: item.candidata_baixa ? "candidata" : "ignorado",
          nosso_numero: item.nosso_numero,
          seu_numero: item.seu_numero,
          data_ocorrencia: item.data_ocorrencia,
          data_credito: item.data_credito,
          valor_centavos: item.valor_centavos.toString(),
          documento_ref: item.documento_ref,
          descricao: item.descricao,
        })),
      };
    });
  }
}
