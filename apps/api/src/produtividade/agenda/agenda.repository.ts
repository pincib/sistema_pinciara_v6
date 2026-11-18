import { Inject, Injectable } from "@nestjs/common";
import {
  DominioErro,
  type PerfilUsuario,
  type RegraRecorrenciaAgenda,
  type VisibilidadeAgenda,
} from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface AgendaEventoDto {
  id: number;
  usuario_id: number;
  titulo: string;
  descricao: string | null;
  inicio: string;
  fim: string;
  dia_inteiro: boolean;
  visibilidade: VisibilidadeAgenda;
  visivel_perfis: string[];
  participante_ids: number[];
  imovel_id: number | null;
  lead_id: number | null;
  regra_recorrencia: RegraRecorrenciaAgenda | null;
  recorrencia_n: number | null;
  serie_id: string | null;
  origem: "manual" | "vencimento" | "visita" | "vistoria" | "followup" | "ciclo_bimestral";
  origem_ref: string | null;
  criado_por: number | null;
  criado_em: string;
  atualizado_em: string;
}

@Injectable()
export class AgendaRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new DominioErro("ERRO_INTERNO", "Banco de dados indisponível");
    }
    return this.db;
  }

  private async hidratarParticipantes(
    conn: Kysely<BancoDados> | Transaction<BancoDados>,
    eventoIds: number[],
  ): Promise<Map<number, number[]>> {
    const mapa = new Map<number, number[]>();
    if (eventoIds.length === 0) {
      return mapa;
    }
    const rows = await conn
      .selectFrom("agenda_participantes")
      .select(["evento_id", "usuario_id"])
      .where("evento_id", "in", eventoIds)
      .orderBy("usuario_id", "asc")
      .execute();

    for (const r of rows) {
      const lista = mapa.get(r.evento_id) ?? [];
      lista.push(r.usuario_id);
      mapa.set(r.evento_id, lista);
    }
    return mapa;
  }

  async buscarPorIds(
    ids: number[],
    executor?: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<AgendaEventoDto[]> {
    if (ids.length === 0) {
      return [];
    }
    const conn = executor ?? this.exigirBanco();
    const rows = await conn
      .selectFrom("agenda_eventos")
      .selectAll()
      .where("id", "in", ids)
      .orderBy("inicio", "asc")
      .orderBy("id", "asc")
      .execute();

    const parts = await this.hidratarParticipantes(
      conn,
      rows.map((r) => r.id),
    );
    return rows.map((r) => ({
      id: r.id,
      usuario_id: r.usuario_id,
      titulo: r.titulo,
      descricao: r.descricao,
      inicio: r.inicio.toISOString(),
      fim: r.fim.toISOString(),
      dia_inteiro: r.dia_inteiro,
      visibilidade: r.visibilidade,
      visivel_perfis: r.visivel_perfis,
      participante_ids: parts.get(r.id) ?? [],
      imovel_id: r.imovel_id,
      lead_id: r.lead_id,
      regra_recorrencia: r.regra_recorrencia,
      recorrencia_n: r.recorrencia_n,
      serie_id: r.serie_id,
      origem: r.origem,
      origem_ref: r.origem_ref,
      criado_por: r.criado_por,
      criado_em: r.criado_em.toISOString(),
      atualizado_em: r.atualizado_em.toISOString(),
    }));
  }

  async listarVisiveisParaUsuario(params: {
    usuarioId: number;
    perfil: PerfilUsuario;
    inicio?: Date;
    fim?: Date;
  }): Promise<AgendaEventoDto[]> {
    const db = this.exigirBanco();
    let q = db
      .selectFrom("agenda_eventos as e")
      .selectAll("e")
      .where((eb) =>
        eb.or([
          eb("e.usuario_id", "=", params.usuarioId),
          eb("e.visibilidade", "=", "publico"),
          eb.and([
            eb("e.visibilidade", "=", "perfis"),
            eb(sql<boolean>`${params.perfil} = ANY(e.visivel_perfis)`, "=", true),
          ]),
          eb.and([
            eb("e.visibilidade", "=", "pessoas"),
            eb.exists(
              eb
                .selectFrom("agenda_participantes as ap")
                .select("ap.usuario_id")
                .whereRef("ap.evento_id", "=", "e.id")
                .where("ap.usuario_id", "=", params.usuarioId),
            ),
          ]),
        ]),
      );

    if (params.inicio) {
      q = q.where("e.fim", ">", params.inicio);
    }
    if (params.fim) {
      q = q.where("e.inicio", "<", params.fim);
    }

    const rows = await q.orderBy("e.inicio", "asc").orderBy("e.id", "asc").execute();
    const parts = await this.hidratarParticipantes(
      db,
      rows.map((r) => r.id),
    );
    return rows.map((r) => ({
      id: r.id,
      usuario_id: r.usuario_id,
      titulo: r.titulo,
      descricao: r.descricao,
      inicio: r.inicio.toISOString(),
      fim: r.fim.toISOString(),
      dia_inteiro: r.dia_inteiro,
      visibilidade: r.visibilidade,
      visivel_perfis: r.visivel_perfis,
      participante_ids: parts.get(r.id) ?? [],
      imovel_id: r.imovel_id,
      lead_id: r.lead_id,
      regra_recorrencia: r.regra_recorrencia,
      recorrencia_n: r.recorrencia_n,
      serie_id: r.serie_id,
      origem: r.origem,
      origem_ref: r.origem_ref,
      criado_por: r.criado_por,
      criado_em: r.criado_em.toISOString(),
      atualizado_em: r.atualizado_em.toISOString(),
    }));
  }

  async listarBrutosParaFeedDono(usuarioId: number) {
    const db = this.exigirBanco();
    return db
      .selectFrom("agenda_eventos")
      .select(["id", "titulo", "descricao", "inicio", "fim", "atualizado_em"])
      .where("usuario_id", "=", usuarioId)
      .orderBy("inicio", "asc")
      .orderBy("id", "asc")
      .execute();
  }
}
