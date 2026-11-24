import { Inject, Injectable } from "@nestjs/common";
import {
  DominioErro,
  type PrioridadeCardKanban,
  type RegraColunaKanban,
  type TipoQuadroKanban,
} from "@pinciara/shared";
import type { Kysely, Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface KanbanChecklistItemDto {
  id: number;
  card_id: number;
  texto: string;
  feito: boolean;
  posicao: string;
}

export interface KanbanCardDto {
  id: number;
  quadro_id: number;
  coluna_id: number;
  titulo: string;
  descricao: string | null;
  responsavel_id: number | null;
  prazo: string | null;
  prioridade: PrioridadeCardKanban;
  imovel_id: number | null;
  lead_id: number | null;
  contrato_id: number | null;
  motivo_perda: string | null;
  posicao: string;
  versao: number;
  campos: Record<string, unknown>;
  checklist: KanbanChecklistItemDto[];
  criado_por: number | null;
  criado_em: string;
  atualizado_em: string;
}

export interface KanbanColunaDto {
  id: number;
  quadro_id: number;
  nome: string;
  posicao: string;
  regra: RegraColunaKanban | null;
  cards: KanbanCardDto[];
}

export interface KanbanQuadroDto {
  id: number;
  nome: string;
  tipo: TipoQuadroKanban;
  imovel_id: number | null;
  criado_por: number | null;
  criado_em: string;
  atualizado_em: string;
  colunas: KanbanColunaDto[];
}

@Injectable()
export class KanbanRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new DominioErro("ERRO_INTERNO", "Banco de dados indisponível");
    }
    return this.db;
  }

  async listarQuadros() {
    const db = this.exigirBanco();
    const rows = await db
      .selectFrom("kanban_quadros")
      .selectAll()
      .where("deletado_em", "is", null)
      .orderBy("id", "asc")
      .execute();
    return {
      dados: rows.map((q) => ({
        id: q.id,
        nome: q.nome,
        tipo: q.tipo,
        imovel_id: q.imovel_id,
        criado_por: q.criado_por,
        criado_em: q.criado_em.toISOString(),
        atualizado_em: q.atualizado_em.toISOString(),
      })),
    };
  }

  async buscarCardPorId(
    id: number,
    executor?: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<KanbanCardDto | null> {
    const conn = executor ?? this.exigirBanco();
    const c = await conn
      .selectFrom("kanban_cards")
      .selectAll()
      .where("id", "=", id)
      .executeTakeFirst();
    if (!c) {
      return null;
    }
    const itens = await conn
      .selectFrom("kanban_checklist")
      .selectAll()
      .where("card_id", "=", id)
      .orderBy("posicao", "asc")
      .orderBy("id", "asc")
      .execute();

    return {
      id: c.id,
      quadro_id: c.quadro_id,
      coluna_id: c.coluna_id,
      titulo: c.titulo,
      descricao: c.descricao,
      responsavel_id: c.responsavel_id,
      prazo: c.prazo,
      prioridade: c.prioridade,
      imovel_id: c.imovel_id,
      lead_id: c.lead_id,
      contrato_id: c.contrato_id,
      motivo_perda: c.motivo_perda,
      posicao: String(c.posicao),
      versao: c.versao,
      campos: c.campos ?? {},
      checklist: itens.map((it) => ({
        id: it.id,
        card_id: it.card_id,
        texto: it.texto,
        feito: it.feito,
        posicao: String(it.posicao),
      })),
      criado_por: c.criado_por,
      criado_em: c.criado_em.toISOString(),
      atualizado_em: c.atualizado_em.toISOString(),
    };
  }

  async buscarQuadroCompleto(
    id: number,
    executor?: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<KanbanQuadroDto | null> {
    const conn = executor ?? this.exigirBanco();
    const q = await conn
      .selectFrom("kanban_quadros")
      .selectAll()
      .where("id", "=", id)
      .where("deletado_em", "is", null)
      .executeTakeFirst();
    if (!q) {
      return null;
    }

    const colunas = await conn
      .selectFrom("kanban_colunas")
      .selectAll()
      .where("quadro_id", "=", id)
      .orderBy("posicao", "asc")
      .orderBy("id", "asc")
      .execute();

    const cards = await conn
      .selectFrom("kanban_cards")
      .selectAll()
      .where("quadro_id", "=", id)
      .orderBy("posicao", "asc")
      .orderBy("id", "asc")
      .execute();

    const cardIds = cards.map((c) => c.id);
    const checklists =
      cardIds.length > 0
        ? await conn
            .selectFrom("kanban_checklist")
            .selectAll()
            .where("card_id", "in", cardIds)
            .orderBy("posicao", "asc")
            .orderBy("id", "asc")
            .execute()
        : [];

    const chkPorCard = new Map<number, KanbanChecklistItemDto[]>();
    for (const ch of checklists) {
      const lista = chkPorCard.get(ch.card_id) ?? [];
      lista.push({
        id: ch.id,
        card_id: ch.card_id,
        texto: ch.texto,
        feito: ch.feito,
        posicao: String(ch.posicao),
      });
      chkPorCard.set(ch.card_id, lista);
    }

    const cardsPorColuna = new Map<number, KanbanCardDto[]>();
    for (const c of cards) {
      const lista = cardsPorColuna.get(c.coluna_id) ?? [];
      lista.push({
        id: c.id,
        quadro_id: c.quadro_id,
        coluna_id: c.coluna_id,
        titulo: c.titulo,
        descricao: c.descricao,
        responsavel_id: c.responsavel_id,
        prazo: c.prazo,
        prioridade: c.prioridade,
        imovel_id: c.imovel_id,
        lead_id: c.lead_id,
        contrato_id: c.contrato_id,
        motivo_perda: c.motivo_perda,
        posicao: String(c.posicao),
        versao: c.versao,
        campos: c.campos ?? {},
        checklist: chkPorCard.get(c.id) ?? [],
        criado_por: c.criado_por,
        criado_em: c.criado_em.toISOString(),
        atualizado_em: c.atualizado_em.toISOString(),
      });
      cardsPorColuna.set(c.coluna_id, lista);
    }

    return {
      id: q.id,
      nome: q.nome,
      tipo: q.tipo,
      imovel_id: q.imovel_id,
      criado_por: q.criado_por,
      criado_em: q.criado_em.toISOString(),
      atualizado_em: q.atualizado_em.toISOString(),
      colunas: colunas.map((col) => ({
        id: col.id,
        quadro_id: col.quadro_id,
        nome: col.nome,
        posicao: String(col.posicao),
        regra: col.regra,
        cards: cardsPorColuna.get(col.id) ?? [],
      })),
    };
  }

  async listarCardsComPrazo(inicio: string, fim: string) {
    const db = this.exigirBanco();
    const rows = await db
      .selectFrom("kanban_cards as c")
      .innerJoin("kanban_quadros as q", "q.id", "c.quadro_id")
      .select([
        "c.id",
        "c.quadro_id",
        "q.nome as quadro_nome",
        "c.titulo",
        "c.prazo",
        "c.prioridade",
      ])
      .where("q.deletado_em", "is", null)
      .where("c.prazo", "is not", null)
      .where("c.prazo", ">=", inicio)
      .where("c.prazo", "<=", fim)
      .orderBy("c.prazo", "asc")
      .orderBy("c.id", "asc")
      .execute();
    return {
      dados: rows.map((r) => ({
        id: r.id,
        quadro_id: r.quadro_id,
        quadro_nome: r.quadro_nome,
        titulo: r.titulo,
        prazo: r.prazo as string,
        prioridade: r.prioridade,
      })),
    };
  }
}
