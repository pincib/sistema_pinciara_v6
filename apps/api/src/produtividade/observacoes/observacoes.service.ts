import { Inject, Injectable } from "@nestjs/common";
import {
  type CriarObservacaoProdutividadeInput,
  DominioErro,
  type PerfilUsuario,
} from "@pinciara/shared";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";

export interface ObservacaoProdutividadeDto {
  id: number;
  card_id: number | null;
  evento_id: number | null;
  autor_id: number;
  autor_nome: string;
  texto: string;
  criado_em: string;
}

export interface UsuarioObservacao {
  id: number;
  perfil: PerfilUsuario;
  ip?: string | null;
}

@Injectable()
export class ObservacoesService {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
  ) {}

  private exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new DominioErro("ERRO_INTERNO", "Banco de dados indisponível");
    }
    return this.db;
  }

  private async exigirAcessoCard(db: Kysely<BancoDados>, cardId: number): Promise<void> {
    const card = await db
      .selectFrom("kanban_cards as c")
      .innerJoin("kanban_quadros as q", "q.id", "c.quadro_id")
      .select("c.id")
      .where("c.id", "=", cardId)
      .where("q.deletado_em", "is", null)
      .executeTakeFirst();
    if (!card) {
      throw new DominioErro("NAO_ENCONTRADO", "Card não encontrado");
    }
  }

  private async exigirAcessoEvento(
    db: Kysely<BancoDados>,
    eventoId: number,
    usuario: UsuarioObservacao,
  ): Promise<void> {
    const evento = await db
      .selectFrom("agenda_eventos as e")
      .select(["e.id"])
      .where("e.id", "=", eventoId)
      .where((eb) =>
        eb.or([
          eb("e.usuario_id", "=", usuario.id),
          eb("e.visibilidade", "=", "publico"),
          eb.and([
            eb("e.visibilidade", "=", "perfis"),
            eb(sql<boolean>`${usuario.perfil} = ANY(e.visivel_perfis)`, "=", true),
          ]),
          eb.and([
            eb("e.visibilidade", "=", "pessoas"),
            eb.exists(
              eb
                .selectFrom("agenda_participantes as ap")
                .select("ap.usuario_id")
                .whereRef("ap.evento_id", "=", "e.id")
                .where("ap.usuario_id", "=", usuario.id),
            ),
          ]),
        ]),
      )
      .executeTakeFirst();
    if (!evento) {
      throw new DominioErro("NAO_ENCONTRADO", "Evento não encontrado");
    }
  }

  async listarPorCard(cardId: number): Promise<{ dados: ObservacaoProdutividadeDto[] }> {
    const db = this.exigirBanco();
    await this.exigirAcessoCard(db, cardId);
    const rows = await db
      .selectFrom("produtividade_observacoes as o")
      .innerJoin("usuarios as u", "u.id", "o.autor_id")
      .select([
        "o.id",
        "o.card_id",
        "o.evento_id",
        "o.autor_id",
        "u.nome as autor_nome",
        "o.texto",
        "o.criado_em",
      ])
      .where("o.card_id", "=", cardId)
      .where("o.deletado_em", "is", null)
      .orderBy("o.criado_em", "asc")
      .orderBy("o.id", "asc")
      .execute();

    return {
      dados: rows.map((r) => ({
        id: r.id,
        card_id: r.card_id,
        evento_id: r.evento_id,
        autor_id: r.autor_id,
        autor_nome: r.autor_nome,
        texto: r.texto,
        criado_em: r.criado_em.toISOString(),
      })),
    };
  }

  async listarPorEvento(
    eventoId: number,
    usuario: UsuarioObservacao,
  ): Promise<{ dados: ObservacaoProdutividadeDto[] }> {
    const db = this.exigirBanco();
    await this.exigirAcessoEvento(db, eventoId, usuario);
    const rows = await db
      .selectFrom("produtividade_observacoes as o")
      .innerJoin("usuarios as u", "u.id", "o.autor_id")
      .select([
        "o.id",
        "o.card_id",
        "o.evento_id",
        "o.autor_id",
        "u.nome as autor_nome",
        "o.texto",
        "o.criado_em",
      ])
      .where("o.evento_id", "=", eventoId)
      .where("o.deletado_em", "is", null)
      .orderBy("o.criado_em", "asc")
      .orderBy("o.id", "asc")
      .execute();

    return {
      dados: rows.map((r) => ({
        id: r.id,
        card_id: r.card_id,
        evento_id: r.evento_id,
        autor_id: r.autor_id,
        autor_nome: r.autor_nome,
        texto: r.texto,
        criado_em: r.criado_em.toISOString(),
      })),
    };
  }

  async criarParaCard(
    cardId: number,
    dados: CriarObservacaoProdutividadeInput,
    usuario: UsuarioObservacao,
  ): Promise<ObservacaoProdutividadeDto> {
    const db = this.exigirBanco();
    await this.exigirAcessoCard(db, cardId);
    return this.inserir({ card_id: cardId, evento_id: null }, dados.texto, usuario);
  }

  async criarParaEvento(
    eventoId: number,
    dados: CriarObservacaoProdutividadeInput,
    usuario: UsuarioObservacao,
  ): Promise<ObservacaoProdutividadeDto> {
    const db = this.exigirBanco();
    await this.exigirAcessoEvento(db, eventoId, usuario);
    return this.inserir({ card_id: null, evento_id: eventoId }, dados.texto, usuario);
  }

  private async inserir(
    alvo: { card_id: number | null; evento_id: number | null },
    texto: string,
    usuario: UsuarioObservacao,
  ): Promise<ObservacaoProdutividadeDto> {
    const db = this.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const inserida = await tx
        .insertInto("produtividade_observacoes")
        .values({
          card_id: alvo.card_id,
          evento_id: alvo.evento_id,
          autor_id: usuario.id,
          texto,
          deletado_em: null,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      const autor = await tx
        .selectFrom("usuarios")
        .select("nome")
        .where("id", "=", usuario.id)
        .executeTakeFirstOrThrow();

      await this.auditoria.registrar(tx, {
        usuarioId: usuario.id,
        ip: usuario.ip ?? null,
        acao: "criar",
        entidade: "produtividade_observacao",
        entidadeId: String(inserida.id),
        depois: { card_id: inserida.card_id, evento_id: inserida.evento_id },
      });

      return {
        id: inserida.id,
        card_id: inserida.card_id,
        evento_id: inserida.evento_id,
        autor_id: inserida.autor_id,
        autor_nome: autor.nome,
        texto: inserida.texto,
        criado_em: inserida.criado_em.toISOString(),
      };
    });
  }

  async remover(id: number, usuario: UsuarioObservacao): Promise<void> {
    const db = this.exigirBanco();
    const agora = this.relogio.agora();
    await db.transaction().execute(async (tx) => {
      const atual = await tx
        .selectFrom("produtividade_observacoes")
        .select(["id", "autor_id", "card_id", "evento_id"])
        .where("id", "=", id)
        .where("deletado_em", "is", null)
        .forUpdate()
        .executeTakeFirst();
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Observação não encontrada");
      }
      if (atual.autor_id !== usuario.id) {
        throw new DominioErro("SEM_PERMISSAO", "Somente o autor pode excluir esta observação");
      }
      await tx
        .updateTable("produtividade_observacoes")
        .set({ deletado_em: agora })
        .where("id", "=", id)
        .execute();

      await this.auditoria.registrar(tx, {
        usuarioId: usuario.id,
        ip: usuario.ip ?? null,
        acao: "apagar",
        entidade: "produtividade_observacao",
        entidadeId: String(id),
        antes: { card_id: atual.card_id, evento_id: atual.evento_id },
      });
    });
  }
}
