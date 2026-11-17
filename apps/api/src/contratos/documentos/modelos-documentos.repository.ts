import { Inject, Injectable } from "@nestjs/common";
import type { Kysely, Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface ModeloContratoVersaoDto {
  id: number;
  versao: number;
  titulo: string;
  texto: string;
  criado_por: number | null;
  criado_em: string;
}

export interface ModeloContratoDto {
  id: number;
  chave: string;
  titulo: string;
  texto_original: string;
  versao_atual: number;
  texto: string;
  versoes: ModeloContratoVersaoDto[];
  criado_em: string;
  atualizado_em: string;
}

@Injectable()
export class ModelosDocumentosRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível");
    }
    return this.db;
  }

  private async montarDto(
    modelo: {
      id: number;
      chave: string;
      titulo: string;
      texto_original: string;
      versao_atual: number;
      criado_em: Date;
      atualizado_em: Date;
    },
    conn: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<ModeloContratoDto> {
    const versoesRows = await conn
      .selectFrom("modelos_contrato_versoes")
      .selectAll()
      .where("modelo_id", "=", modelo.id)
      .orderBy("versao", "desc")
      .execute();

    const versoes: ModeloContratoVersaoDto[] = versoesRows.map((v) => ({
      id: v.id,
      versao: v.versao,
      titulo: v.titulo,
      texto: v.texto,
      criado_por: v.criado_por,
      criado_em: v.criado_em.toISOString(),
    }));

    return {
      id: modelo.id,
      chave: modelo.chave,
      titulo: modelo.titulo,
      texto_original: modelo.texto_original,
      versao_atual: modelo.versao_atual,
      texto: versoes[0]?.texto ?? modelo.texto_original,
      versoes,
      criado_em: modelo.criado_em.toISOString(),
      atualizado_em: modelo.atualizado_em.toISOString(),
    };
  }

  async listarModelos(): Promise<ModeloContratoDto[]> {
    const db = this.exigirBanco();
    const modelos = await db
      .selectFrom("modelos_contrato")
      .selectAll()
      .orderBy("id", "asc")
      .execute();
    const saida: ModeloContratoDto[] = [];
    for (const m of modelos) {
      saida.push(await this.montarDto(m, db));
    }
    return saida;
  }

  async buscarModelo(
    modeloId?: number,
    conn?: Kysely<BancoDados> | Transaction<BancoDados>,
    travar = false,
  ): Promise<ModeloContratoDto | null> {
    const c = conn ?? this.exigirBanco();
    let q = c.selectFrom("modelos_contrato").selectAll();
    if (modeloId !== undefined) {
      q = q.where("id", "=", modeloId);
    } else {
      q = q.orderBy("id", "asc").limit(1);
    }
    if (travar) {
      q = q.forUpdate();
    }
    const row = await q.executeTakeFirst();
    if (!row) return null;
    return this.montarDto(row, c);
  }

  async criarNovaVersao(
    modeloId: number,
    novaVersao: number,
    titulo: string,
    texto: string,
    criadoPor: number | null,
    tx: Transaction<BancoDados>,
  ): Promise<ModeloContratoDto> {
    await tx
      .insertInto("modelos_contrato_versoes")
      .values({
        modelo_id: modeloId,
        versao: novaVersao,
        titulo,
        texto,
        criado_por: criadoPor,
      })
      .execute();

    await tx
      .updateTable("modelos_contrato")
      .set({
        titulo,
        versao_atual: novaVersao,
        atualizado_em: new Date(),
      })
      .where("id", "=", modeloId)
      .executeTakeFirstOrThrow();

    const atualizado = await this.buscarModelo(modeloId, tx);
    if (!atualizado) {
      throw new Error("Modelo de contrato não encontrado após criação de versão");
    }
    return atualizado;
  }

  async buscarDadosCompletosContratoParaDocumento(contratoId: number) {
    const db = this.exigirBanco();
    const contrato = await db
      .selectFrom("contratos")
      .selectAll()
      .where("id", "=", contratoId)
      .where("deletado_em", "is", null)
      .executeTakeFirst();
    if (!contrato) return null;

    const imovel = await db
      .selectFrom("imoveis")
      .select([
        "id",
        "codigo",
        "logradouro",
        "numero",
        "complemento",
        "bairro",
        "cidade",
        "estado",
        "cep",
      ])
      .where("id", "=", contrato.imovel_id)
      .executeTakeFirst();

    const proprietarios = await db
      .selectFrom("imovel_proprietarios as ip")
      .innerJoin("pessoas as p", "p.id", "ip.pessoa_id")
      .select(["p.nome", "p.cpf_cnpj", "ip.cota_pb"])
      .where("ip.imovel_id", "=", contrato.imovel_id)
      .where("ip.ativo", "=", true)
      .execute();

    const inquilinos = await db
      .selectFrom("contrato_inquilinos as ci")
      .innerJoin("pessoas as p", "p.id", "ci.pessoa_id")
      .select(["p.nome", "p.cpf_cnpj", "ci.cota_pb"])
      .where("ci.contrato_id", "=", contratoId)
      .where("ci.ativo", "=", true)
      .execute();

    const garantias = await db
      .selectFrom("garantias")
      .select(["tipo", "status", "valor_centavos", "seguradora", "apolice_ou_titulo"])
      .where("contrato_id", "=", contratoId)
      .orderBy("id", "desc")
      .execute();

    return { contrato, imovel, proprietarios, inquilinos, garantias };
  }

  async buscarReajusteDoContrato(contratoId: number, reajusteId: number) {
    const db = this.exigirBanco();
    return (
      (await db
        .selectFrom("reajustes")
        .selectAll()
        .where("id", "=", reajusteId)
        .where("contrato_id", "=", contratoId)
        .executeTakeFirst()) ?? null
    );
  }
}
