import { Inject, Injectable } from "@nestjs/common";
import {
  type AtualizarCardKanbanInput,
  type AtualizarChecklistKanbanInput,
  type AtualizarColunaKanbanInput,
  type AtualizarQuadroKanbanInput,
  type CriarCardKanbanInput,
  type CriarChecklistKanbanInput,
  type CriarColunaKanbanInput,
  type CriarQuadroKanbanInput,
  DominioErro,
  type MoverCardKanbanInput,
} from "@pinciara/shared";
import { sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import type { AtorComercial } from "../../comercial/lead.policy.js";
import { AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { ModulosRegistryService } from "../../nucleo/modulos.registry.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import {
  type KanbanCardDto,
  type KanbanChecklistItemDto,
  type KanbanQuadroDto,
  KanbanRepository,
} from "./kanban.repository.js";

const PASSO_POSICAO_KANBAN = 1_000_000_000n;

@Injectable()
export class KanbanService {
  constructor(
    @Inject(KanbanRepository) private readonly repo: KanbanRepository,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
    @Inject(ModulosRegistryService) private readonly modulos: ModulosRegistryService,
  ) {}

  async listarQuadros() {
    return this.repo.listarQuadros();
  }

  async listarCardsComPrazo(inicio: string, fim: string) {
    return this.repo.listarCardsComPrazo(inicio, fim);
  }

  async buscarQuadroPorId(id: number): Promise<KanbanQuadroDto> {
    const quadro = await this.repo.buscarQuadroCompleto(id);
    if (!quadro) {
      throw new DominioErro("NAO_ENCONTRADO", "Quadro Kanban não encontrado");
    }
    return quadro;
  }

  async criarQuadro(
    dados: CriarQuadroKanbanInput,
    ator: AtorComercial = {},
  ): Promise<KanbanQuadroDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      if (dados.imovel_id) {
        const imovel = await tx
          .selectFrom("imoveis")
          .select("id")
          .where("id", "=", dados.imovel_id)
          .where("deletado_em", "is", null)
          .executeTakeFirst();
        if (!imovel) {
          throw new DominioErro("NAO_ENCONTRADO", "Imóvel não encontrado");
        }
      }

      const inserido = await tx
        .insertInto("kanban_quadros")
        .values({
          nome: dados.nome,
          tipo: dados.tipo,
          imovel_id: dados.imovel_id ?? null,
          criado_por: ator.usuarioId ?? null,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      const quadro = await this.repo.buscarQuadroCompleto(inserido.id, tx);
      if (!quadro) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao carregar quadro criado");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "kanban_quadro",
        entidadeId: String(quadro.id),
        depois: { nome: quadro.nome, tipo: quadro.tipo },
      });

      return quadro;
    });
  }

  async atualizarQuadro(
    id: number,
    dados: AtualizarQuadroKanbanInput,
    ator: AtorComercial = {},
  ): Promise<KanbanQuadroDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();
    return db.transaction().execute(async (tx) => {
      const atual = await tx
        .selectFrom("kanban_quadros")
        .selectAll()
        .where("id", "=", id)
        .executeTakeFirst();
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Quadro Kanban não encontrado");
      }

      await tx
        .updateTable("kanban_quadros")
        .set({
          ...(dados.nome !== undefined ? { nome: dados.nome } : {}),
          ...(dados.tipo !== undefined ? { tipo: dados.tipo } : {}),
          ...(dados.imovel_id !== undefined ? { imovel_id: dados.imovel_id } : {}),
          atualizado_em: agora,
        })
        .where("id", "=", id)
        .execute();

      const quadro = await this.repo.buscarQuadroCompleto(id, tx);
      if (!quadro) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao recarregar quadro");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "kanban_quadro",
        entidadeId: String(id),
        depois: { nome: quadro.nome, tipo: quadro.tipo },
      });

      return quadro;
    });
  }

  async removerQuadro(id: number, ator: AtorComercial = {}): Promise<void> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();
    await db.transaction().execute(async (tx) => {
      const atual = await tx
        .selectFrom("kanban_quadros")
        .select(["id", "nome", "tipo", "imovel_id", "criado_por"])
        .where("id", "=", id)
        .where("deletado_em", "is", null)
        .forUpdate()
        .executeTakeFirst();
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Quadro Kanban não encontrado");
      }
      await tx
        .updateTable("kanban_quadros")
        .set({ deletado_em: agora, atualizado_em: agora })
        .where("id", "=", id)
        .execute();
      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "apagar",
        entidade: "kanban_quadro",
        entidadeId: String(id),
        antes: {
          nome: atual.nome,
          tipo: atual.tipo,
          imovel_id: atual.imovel_id,
          criado_por: atual.criado_por,
        },
        depois: { deletado_em: agora.toISOString() },
      });
    });
  }

  async criarColuna(quadroId: number, dados: CriarColunaKanbanInput, ator: AtorComercial = {}) {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const quadro = await tx
        .selectFrom("kanban_quadros")
        .select("id")
        .where("id", "=", quadroId)
        .where("deletado_em", "is", null)
        .forUpdate()
        .executeTakeFirst();
      if (!quadro) {
        throw new DominioErro("NAO_ENCONTRADO", "Quadro Kanban não encontrado");
      }

      const maxRow = await tx
        .selectFrom("kanban_colunas")
        .select(sql<string | null>`max(posicao)::text`.as("max_pos"))
        .where("quadro_id", "=", quadroId)
        .executeTakeFirst();

      const novaPos = (maxRow?.max_pos ? BigInt(maxRow.max_pos) : 0n) + PASSO_POSICAO_KANBAN;
      const col = await tx
        .insertInto("kanban_colunas")
        .values({
          quadro_id: quadroId,
          nome: dados.nome,
          regra: dados.regra ?? null,
          posicao: novaPos,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "kanban_coluna",
        entidadeId: String(col.id),
        depois: { quadro_id: quadroId, nome: col.nome },
      });

      return {
        id: col.id,
        quadro_id: col.quadro_id,
        nome: col.nome,
        posicao: String(col.posicao),
        regra: col.regra,
        cards: [],
      };
    });
  }

  async atualizarColuna(id: number, dados: AtualizarColunaKanbanInput, ator: AtorComercial = {}) {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();
    return db.transaction().execute(async (tx) => {
      const col = await tx
        .updateTable("kanban_colunas")
        .set({
          ...(dados.nome !== undefined ? { nome: dados.nome } : {}),
          ...(dados.regra !== undefined ? { regra: dados.regra } : {}),
          atualizado_em: agora,
        })
        .where("id", "=", id)
        .returningAll()
        .executeTakeFirst();
      if (!col) {
        throw new DominioErro("NAO_ENCONTRADO", "Coluna Kanban não encontrada");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "kanban_coluna",
        entidadeId: String(id),
        depois: { nome: col.nome, regra: col.regra },
      });

      return {
        id: col.id,
        quadro_id: col.quadro_id,
        nome: col.nome,
        posicao: String(col.posicao),
        regra: col.regra,
      };
    });
  }

  async criarCard(
    quadroId: number,
    dados: CriarCardKanbanInput,
    ator: AtorComercial = {},
  ): Promise<KanbanCardDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const col = await tx
        .selectFrom("kanban_colunas")
        .select(["id", "quadro_id"])
        .where("id", "=", dados.coluna_id)
        .forUpdate()
        .executeTakeFirst();
      if (!col || col.quadro_id !== quadroId) {
        throw new DominioErro("NAO_ENCONTRADO", "Coluna não encontrada no quadro informado");
      }

      if (dados.imovel_id) {
        const imovel = await tx
          .selectFrom("imoveis")
          .select("id")
          .where("id", "=", dados.imovel_id)
          .where("deletado_em", "is", null)
          .executeTakeFirst();
        if (!imovel) {
          throw new DominioErro("NAO_ENCONTRADO", "Imóvel não encontrado");
        }
      }

      if (dados.contrato_id) {
        if (!(await this.modulos.estaAtivo("contratos"))) {
          throw new DominioErro("NAO_ENCONTRADO", "Módulo desativado");
        }
        const contrato = await tx
          .selectFrom("contratos")
          .select("id")
          .where("id", "=", dados.contrato_id)
          .where("deletado_em", "is", null)
          .executeTakeFirst();
        if (!contrato) {
          throw new DominioErro("NAO_ENCONTRADO", "Contrato não encontrado");
        }
      }

      const maxRow = await tx
        .selectFrom("kanban_cards")
        .select(sql<string | null>`max(posicao)::text`.as("max_pos"))
        .where("coluna_id", "=", dados.coluna_id)
        .executeTakeFirst();

      const novaPos = (maxRow?.max_pos ? BigInt(maxRow.max_pos) : 0n) + PASSO_POSICAO_KANBAN;
      const card = await tx
        .insertInto("kanban_cards")
        .values({
          quadro_id: quadroId,
          coluna_id: dados.coluna_id,
          titulo: dados.titulo,
          descricao: dados.descricao ?? null,
          responsavel_id: dados.responsavel_id ?? null,
          prazo: dados.prazo ?? null,
          prioridade: dados.prioridade,
          imovel_id: dados.imovel_id ?? null,
          lead_id: dados.lead_id ?? null,
          contrato_id: dados.contrato_id ?? null,
          motivo_perda: null,
          posicao: novaPos,
          campos: dados.campos ?? {},
          criado_por: ator.usuarioId ?? null,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      const dto = await this.repo.buscarCardPorId(card.id, tx);
      if (!dto) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao carregar card criado");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "kanban_card",
        entidadeId: String(dto.id),
        depois: { quadro_id: quadroId, coluna_id: dto.coluna_id, titulo: dto.titulo },
      });

      return dto;
    });
  }

  async atualizarCard(
    id: number,
    dados: AtualizarCardKanbanInput,
    ator: AtorComercial = {},
  ): Promise<KanbanCardDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const atual = await tx
        .selectFrom("kanban_cards")
        .select(["id", "versao"])
        .where("id", "=", id)
        .forUpdate()
        .executeTakeFirst();
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Card não encontrado");
      }

      if (dados.contrato_id) {
        if (!(await this.modulos.estaAtivo("contratos"))) {
          throw new DominioErro("NAO_ENCONTRADO", "Módulo desativado");
        }
        const contrato = await tx
          .selectFrom("contratos")
          .select("id")
          .where("id", "=", dados.contrato_id)
          .where("deletado_em", "is", null)
          .executeTakeFirst();
        if (!contrato) {
          throw new DominioErro("NAO_ENCONTRADO", "Contrato não encontrado");
        }
      }

      const res = await tx
        .updateTable("kanban_cards")
        .set({
          ...(dados.titulo !== undefined ? { titulo: dados.titulo } : {}),
          ...(dados.descricao !== undefined ? { descricao: dados.descricao } : {}),
          ...(dados.responsavel_id !== undefined ? { responsavel_id: dados.responsavel_id } : {}),
          ...(dados.prazo !== undefined ? { prazo: dados.prazo } : {}),
          ...(dados.prioridade !== undefined ? { prioridade: dados.prioridade } : {}),
          ...(dados.imovel_id !== undefined ? { imovel_id: dados.imovel_id } : {}),
          ...(dados.lead_id !== undefined ? { lead_id: dados.lead_id } : {}),
          ...(dados.contrato_id !== undefined ? { contrato_id: dados.contrato_id } : {}),
          ...(dados.campos !== undefined ? { campos: dados.campos } : {}),
          atualizado_em: agora,
        })
        .where("id", "=", id)
        .where("versao", "=", dados.versao)
        .returning("id")
        .executeTakeFirst();

      if (!res) {
        throw new DominioErro("CONFLITO_VERSAO", "Card alterado por outro usuário");
      }

      const dto = await this.repo.buscarCardPorId(id, tx);
      if (!dto) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao carregar card atualizado");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "kanban_card",
        entidadeId: String(id),
        antes: { versao: atual.versao },
        depois: { versao: dto.versao },
      });

      return dto;
    });
  }

  // shortcut: exclusão física (cards não têm deletado_em); checklist e observações caem em cascata. Auditado.
  async removerCard(id: number, ator: AtorComercial = {}): Promise<void> {
    const db = this.repo.exigirBanco();
    await db.transaction().execute(async (tx) => {
      const atual = await tx
        .selectFrom("kanban_cards")
        .select(["id", "quadro_id", "coluna_id", "titulo"])
        .where("id", "=", id)
        .forUpdate()
        .executeTakeFirst();
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Card não encontrado");
      }
      await tx.deleteFrom("kanban_cards").where("id", "=", id).execute();
      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "apagar",
        entidade: "kanban_card",
        entidadeId: String(id),
        antes: { quadro_id: atual.quadro_id, coluna_id: atual.coluna_id, titulo: atual.titulo },
        depois: null,
      });
    });
  }

  private async renumerarColuna(
    tx: Transaction<BancoDados>,
    colunaId: number,
    excluirCardId: number,
  ): Promise<void> {
    await sql`
      UPDATE public.kanban_cards AS kc
      SET posicao = sub.nova_pos
      FROM (
        SELECT
          id,
          (row_number() OVER (ORDER BY posicao ASC, id ASC))::bigint * ${PASSO_POSICAO_KANBAN.toString()}::bigint AS nova_pos
        FROM public.kanban_cards
        WHERE coluna_id = ${colunaId} AND id <> ${excluirCardId}
      ) AS sub
      WHERE kc.id = sub.id AND kc.posicao <> sub.nova_pos
    `.execute(tx);
  }

  private async obterPosicaoVizinho(
    tx: Transaction<BancoDados>,
    colunaId: number,
    vizinhoId: number,
  ): Promise<bigint> {
    const row = await tx
      .selectFrom("kanban_cards")
      .select(["id", "coluna_id", "posicao"])
      .where("id", "=", vizinhoId)
      .executeTakeFirst();
    if (!row || row.coluna_id !== colunaId) {
      throw new DominioErro(
        "REGRA_NEGOCIO",
        "Card vizinho informado não pertence à coluna de destino",
      );
    }
    return BigInt(row.posicao);
  }

  private async resolverPosicaoIntervalo(
    tx: Transaction<BancoDados>,
    colunaId: number,
    cardId: number,
    anteriorId?: number | null,
    proximoId?: number | null,
  ): Promise<bigint> {
    if (!anteriorId && !proximoId) {
      const maxRow = await tx
        .selectFrom("kanban_cards")
        .select(sql<string | null>`max(posicao)::text`.as("max_pos"))
        .where("coluna_id", "=", colunaId)
        .where("id", "<>", cardId)
        .executeTakeFirst();
      return (maxRow?.max_pos ? BigInt(maxRow.max_pos) : 0n) + PASSO_POSICAO_KANBAN;
    }

    let prevPos: bigint | null = anteriorId
      ? await this.obterPosicaoVizinho(tx, colunaId, anteriorId)
      : null;
    let nextPos: bigint | null = proximoId
      ? await this.obterPosicaoVizinho(tx, colunaId, proximoId)
      : null;

    if (prevPos !== null && nextPos === null) {
      const sucessor = await tx
        .selectFrom("kanban_cards")
        .select("posicao")
        .where("coluna_id", "=", colunaId)
        .where("id", "<>", cardId)
        .where("posicao", ">", prevPos)
        .orderBy("posicao", "asc")
        .limit(1)
        .executeTakeFirst();
      if (!sucessor) {
        return prevPos + PASSO_POSICAO_KANBAN;
      }
      nextPos = BigInt(sucessor.posicao);
    } else if (prevPos === null && nextPos !== null) {
      const antecessor = await tx
        .selectFrom("kanban_cards")
        .select("posicao")
        .where("coluna_id", "=", colunaId)
        .where("id", "<>", cardId)
        .where("posicao", "<", nextPos)
        .orderBy("posicao", "desc")
        .limit(1)
        .executeTakeFirst();
      prevPos = antecessor ? BigInt(antecessor.posicao) : 0n;
    }

    if (prevPos === null || nextPos === null) {
      throw new DominioErro("REGRA_NEGOCIO", "Referência de vizinhança inválida");
    }
    if (prevPos >= nextPos) {
      throw new DominioErro("REGRA_NEGOCIO", "Ordem dos vizinhos no Kanban é inconsistente");
    }

    if (nextPos - prevPos <= 1n) {
      await this.renumerarColuna(tx, colunaId, cardId);
      if (anteriorId) {
        prevPos = await this.obterPosicaoVizinho(tx, colunaId, anteriorId);
      }
      if (proximoId) {
        nextPos = await this.obterPosicaoVizinho(tx, colunaId, proximoId);
      }
      if (!anteriorId && proximoId) {
        const antecessor = await tx
          .selectFrom("kanban_cards")
          .select("posicao")
          .where("coluna_id", "=", colunaId)
          .where("id", "<>", cardId)
          .where("posicao", "<", nextPos)
          .orderBy("posicao", "desc")
          .limit(1)
          .executeTakeFirst();
        prevPos = antecessor ? BigInt(antecessor.posicao) : 0n;
      }
      if (anteriorId && !proximoId) {
        const sucessor = await tx
          .selectFrom("kanban_cards")
          .select("posicao")
          .where("coluna_id", "=", colunaId)
          .where("id", "<>", cardId)
          .where("posicao", ">", prevPos)
          .orderBy("posicao", "asc")
          .limit(1)
          .executeTakeFirst();
        if (!sucessor) {
          return prevPos + PASSO_POSICAO_KANBAN;
        }
        nextPos = BigInt(sucessor.posicao);
      }
    }

    return prevPos + (nextPos - prevPos) / 2n;
  }

  async moverCard(
    id: number,
    dados: MoverCardKanbanInput,
    ator: AtorComercial = {},
  ): Promise<KanbanCardDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const atual = await tx
        .selectFrom("kanban_cards")
        .selectAll()
        .where("id", "=", id)
        .forUpdate()
        .executeTakeFirst();
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Card não encontrado");
      }
      if (atual.versao !== dados.versao) {
        throw new DominioErro("CONFLITO_VERSAO", "Card atualizado por outro usuário");
      }

      const colunaDestino = await tx
        .selectFrom("kanban_colunas")
        .select(["id", "quadro_id", "regra"])
        .where("id", "=", dados.colunaId)
        .forUpdate()
        .executeTakeFirst();
      if (!colunaDestino || colunaDestino.quadro_id !== atual.quadro_id) {
        throw new DominioErro("NAO_ENCONTRADO", "Coluna de destino não encontrada neste quadro");
      }

      if (colunaDestino.regra === "motivo_obrigatorio") {
        const motivo = dados.motivo?.trim() ?? "";
        if (motivo.length < 3) {
          throw new DominioErro(
            "REGRA_NEGOCIO",
            "Coluna exige justificativa com ao menos 3 caracteres",
          );
        }
      }

      const novaPosicao = await this.resolverPosicaoIntervalo(
        tx,
        dados.colunaId,
        id,
        dados.anteriorId,
        dados.proximoId,
      );

      const atualizado = await tx
        .updateTable("kanban_cards")
        .set({
          coluna_id: dados.colunaId,
          posicao: novaPosicao,
          ...(dados.motivo !== undefined ? { motivo_perda: dados.motivo } : {}),
          atualizado_em: agora,
        })
        .where("id", "=", id)
        .where("versao", "=", dados.versao)
        .returning("id")
        .executeTakeFirst();

      if (!atualizado) {
        throw new DominioErro("CONFLITO_VERSAO", "Card atualizado por outro usuário");
      }

      const dto = await this.repo.buscarCardPorId(id, tx);
      if (!dto) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao recarregar card movido");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "kanban_card",
        entidadeId: String(id),
        antes: { coluna_id: atual.coluna_id, posicao: String(atual.posicao) },
        depois: { coluna_id: dto.coluna_id, posicao: dto.posicao },
      });

      return dto;
    });
  }

  async adicionarChecklist(
    cardId: number,
    dados: CriarChecklistKanbanInput,
    ator: AtorComercial = {},
  ): Promise<KanbanChecklistItemDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const card = await tx
        .selectFrom("kanban_cards")
        .select("id")
        .where("id", "=", cardId)
        .forUpdate()
        .executeTakeFirst();
      if (!card) {
        throw new DominioErro("NAO_ENCONTRADO", "Card não encontrado");
      }

      const maxRow = await tx
        .selectFrom("kanban_checklist")
        .select(sql<string | null>`max(posicao)::text`.as("max_pos"))
        .where("card_id", "=", cardId)
        .executeTakeFirst();
      const novaPos = (maxRow?.max_pos ? BigInt(maxRow.max_pos) : 0n) + PASSO_POSICAO_KANBAN;

      const item = await tx
        .insertInto("kanban_checklist")
        .values({
          card_id: cardId,
          texto: dados.texto,
          feito: false,
          posicao: novaPos,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "kanban_checklist",
        entidadeId: String(item.id),
        depois: { card_id: cardId, texto: item.texto },
      });

      return {
        id: item.id,
        card_id: item.card_id,
        texto: item.texto,
        feito: item.feito,
        posicao: String(item.posicao),
      };
    });
  }

  async atualizarChecklist(
    id: number,
    dados: AtualizarChecklistKanbanInput,
    ator: AtorComercial = {},
  ): Promise<KanbanChecklistItemDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();
    return db.transaction().execute(async (tx) => {
      const item = await tx
        .updateTable("kanban_checklist")
        .set({
          ...(dados.texto !== undefined ? { texto: dados.texto } : {}),
          ...(dados.feito !== undefined ? { feito: dados.feito } : {}),
          atualizado_em: agora,
        })
        .where("id", "=", id)
        .returningAll()
        .executeTakeFirst();
      if (!item) {
        throw new DominioErro("NAO_ENCONTRADO", "Item de checklist não encontrado");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "kanban_checklist",
        entidadeId: String(id),
        depois: { feito: item.feito },
      });

      return {
        id: item.id,
        card_id: item.card_id,
        texto: item.texto,
        feito: item.feito,
        posicao: String(item.posicao),
      };
    });
  }
}
