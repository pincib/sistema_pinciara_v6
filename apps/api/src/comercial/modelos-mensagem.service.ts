import { Inject, Injectable } from "@nestjs/common";
import { type AtualizarModeloMensagemInput, DominioErro } from "@pinciara/shared";
import type { Kysely } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { type AtorAuditoria, AuditoriaService } from "../nucleo/auditoria/auditoria.service.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";

export type ChaveModeloMensagem = "followup_lead" | "atualizacao_bimestral";

export interface ModeloMensagemVersaoDto {
  versao: number;
  texto: string;
  autor_id: number | null;
  criado_em: string;
}

export interface ModeloMensagemDto {
  id: number;
  chave: ChaveModeloMensagem;
  titulo: string;
  texto_original: string;
  texto: string;
  versao: number;
  autor_id: number | null;
  atualizado_em: string;
  historico: ModeloMensagemVersaoDto[];
}

@Injectable()
export class ModelosMensagemService {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  private exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new DominioErro("ERRO_INTERNO", "Banco de dados indisponível");
    }
    return this.db;
  }

  async obterModelo(chave: ChaveModeloMensagem): Promise<ModeloMensagemDto> {
    const db = this.exigirBanco();
    const row = await db
      .selectFrom("modelos_mensagem")
      .selectAll()
      .where("chave", "=", chave)
      .executeTakeFirst();

    if (!row) {
      throw new DominioErro("NAO_ENCONTRADO", `Modelo de mensagem "${chave}" não encontrado`);
    }

    const versoes = await db
      .selectFrom("modelos_mensagem_versoes")
      .select(["versao", "texto", "autor_id", "criado_em"])
      .where("modelo_id", "=", row.id)
      .orderBy("versao", "desc")
      .execute();

    return {
      id: row.id,
      chave: row.chave,
      titulo: row.titulo,
      texto_original: row.texto_original,
      texto: row.texto,
      versao: row.versao,
      autor_id: row.autor_id,
      atualizado_em: row.atualizado_em.toISOString(),
      historico: versoes.map((v) => ({
        versao: v.versao,
        texto: v.texto,
        autor_id: v.autor_id,
        criado_em: v.criado_em.toISOString(),
      })),
    };
  }

  async atualizarModelo(
    chave: ChaveModeloMensagem,
    dados: AtualizarModeloMensagemInput,
    ator: AtorAuditoria = {},
  ): Promise<ModeloMensagemDto> {
    const db = this.exigirBanco();
    await db.transaction().execute(async (tx) => {
      const atual = await tx
        .selectFrom("modelos_mensagem")
        .selectAll()
        .where("chave", "=", chave)
        .forUpdate()
        .executeTakeFirst();

      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", `Modelo de mensagem "${chave}" não encontrado`);
      }

      const novoTexto = dados.restaurar_original
        ? atual.texto_original
        : (dados.texto ?? atual.texto);
      const novaVersao = atual.versao + 1;
      const agora = new Date();

      await tx
        .updateTable("modelos_mensagem")
        .set({
          texto: novoTexto,
          versao: novaVersao,
          autor_id: ator.usuarioId ?? null,
          atualizado_em: agora,
        })
        .where("id", "=", atual.id)
        .execute();

      await tx
        .insertInto("modelos_mensagem_versoes")
        .values({
          modelo_id: atual.id,
          chave: atual.chave,
          versao: novaVersao,
          texto: novoTexto,
          autor_id: ator.usuarioId ?? null,
        })
        .execute();

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "modelo_mensagem",
        entidadeId: chave,
        antes: { versao: atual.versao },
        depois: { versao: novaVersao, restaurar_original: Boolean(dados.restaurar_original) },
      });
    });

    return this.obterModelo(chave);
  }
}
