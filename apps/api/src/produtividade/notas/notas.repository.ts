import { Inject, Injectable } from "@nestjs/common";
import { DominioErro, type EstadoNota, type FiltroNotasInput } from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { escaparLike } from "../../shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface NotaDto {
  id: number;
  parent_id: number | null;
  titulo: string;
  conteudo: Record<string, unknown>;
  favorita: boolean;
  estado: EstadoNota;
  arquivado_em: string | null;
  imovel_id: number | null;
  lead_id: number | null;
  pessoa_id: number | null;
  versao: number;
  posicao: string;
  criado_por: number | null;
  deletado_em: string | null;
  criado_em: string;
  atualizado_em: string;
}

export interface NotaArvoreDto extends NotaDto {
  filhos: NotaArvoreDto[];
}

export interface NotaVersaoDto {
  id: number;
  nota_id: number;
  versao: number;
  titulo: string;
  conteudo: Record<string, unknown>;
  criado_por: number | null;
  criado_em: string;
}

function mapearNota(row: {
  id: number;
  parent_id: number | null;
  titulo: string;
  conteudo: Record<string, unknown>;
  favorita: boolean;
  estado: EstadoNota;
  arquivado_em: Date | null;
  imovel_id: number | null;
  lead_id: number | null;
  pessoa_id: number | null;
  versao: number;
  posicao: bigint;
  criado_por: number | null;
  deletado_em: Date | null;
  criado_em: Date;
  atualizado_em: Date;
}): NotaDto {
  return {
    id: row.id,
    parent_id: row.parent_id,
    titulo: row.titulo,
    conteudo: row.conteudo,
    favorita: row.favorita,
    estado: row.estado,
    arquivado_em: row.arquivado_em ? row.arquivado_em.toISOString() : null,
    imovel_id: row.imovel_id,
    lead_id: row.lead_id,
    pessoa_id: row.pessoa_id,
    versao: row.versao,
    posicao: String(row.posicao),
    criado_por: row.criado_por,
    deletado_em: row.deletado_em ? row.deletado_em.toISOString() : null,
    criado_em: row.criado_em.toISOString(),
    atualizado_em: row.atualizado_em.toISOString(),
  };
}

@Injectable()
export class NotasRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new DominioErro("ERRO_INTERNO", "Banco de dados indisponível");
    }
    return this.db;
  }

  async buscarPorId(
    id: number,
    executor?: Kysely<BancoDados> | Transaction<BancoDados>,
    incluirDeletado = false,
  ): Promise<NotaDto | null> {
    const conn = executor ?? this.exigirBanco();
    let q = conn.selectFrom("notas").selectAll().where("id", "=", id);
    if (!incluirDeletado) {
      q = q.where("deletado_em", "is", null);
    }
    const row = await q.executeTakeFirst();
    return row ? mapearNota(row) : null;
  }

  async listar(filtro: FiltroNotasInput): Promise<{ dados: NotaDto[]; arvore: NotaArvoreDto[] }> {
    const db = this.exigirBanco();
    let q = db.selectFrom("notas").selectAll();

    if (filtro.estado === "lixeira") {
      q = q.where("estado", "=", "lixeira");
    } else if (filtro.estado) {
      q = q.where("estado", "=", filtro.estado).where("deletado_em", "is", null);
    } else {
      q = q.where("deletado_em", "is", null);
    }

    if (filtro.favorita !== undefined) {
      q = q.where("favorita", "=", filtro.favorita);
    }
    if (filtro.imovel_id) {
      q = q.where("imovel_id", "=", filtro.imovel_id);
    }
    if (filtro.lead_id) {
      q = q.where("lead_id", "=", filtro.lead_id);
    }
    if (filtro.pessoa_id) {
      q = q.where("pessoa_id", "=", filtro.pessoa_id);
    }
    if (filtro.parentId) {
      q = q.where("parent_id", "=", filtro.parentId);
    }
    if (filtro.q) {
      const padrao = `%${escaparLike(filtro.q.toLowerCase())}%`;
      q = q.where(sql<boolean>`lower(titulo) LIKE ${padrao} ESCAPE '\\'`, "=", true);
    }

    const rows = await q.orderBy("posicao", "asc").orderBy("id", "asc").execute();
    const dados = rows.map(mapearNota);

    const porId = new Map<number, NotaArvoreDto>();
    for (const n of dados) {
      porId.set(n.id, { ...n, filhos: [] });
    }
    const raizes: NotaArvoreDto[] = [];
    for (const no of porId.values()) {
      const pai = no.parent_id !== null ? porId.get(no.parent_id) : undefined;
      if (pai) {
        pai.filhos.push(no);
      } else {
        raizes.push(no);
      }
    }

    return { dados, arvore: raizes };
  }

  async listarVersoes(notaId: number): Promise<NotaVersaoDto[]> {
    const db = this.exigirBanco();
    const rows = await db
      .selectFrom("nota_versoes")
      .selectAll()
      .where("nota_id", "=", notaId)
      .orderBy("versao", "desc")
      .execute();

    return rows.map((v) => ({
      id: v.id,
      nota_id: v.nota_id,
      versao: v.versao,
      titulo: v.titulo,
      conteudo: v.conteudo,
      criado_por: v.criado_por,
      criado_em: v.criado_em.toISOString(),
    }));
  }
}
