import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import {
  type AtualizarAgendaEventoInput,
  type CriarAgendaEventoInput,
  DominioErro,
  type EscopoAgenda,
  type ListarAgendaEventosQueryInput,
  type PerfilUsuario,
  type RegraRecorrenciaAgenda,
  ultimoDiaDoMes,
} from "@pinciara/shared";
import { sql } from "kysely";
import type { AtorComercial } from "../../comercial/lead.policy.js";
import { AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { PermissoesService } from "../../nucleo/perfis/permissoes.service.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import { gerarCalendarioIcs } from "./agenda.ics.js";
import { type AgendaEventoDto, AgendaRepository } from "./agenda.repository.js";

const FORMATADOR_SP = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

function extrairPartesSp(data: Date): {
  ano: number;
  mes: number;
  dia: number;
  hora: number;
  minuto: number;
  segundo: number;
} {
  const mapa = new Map<string, number>();
  for (const parte of FORMATADOR_SP.formatToParts(data)) {
    if (parte.type !== "literal") {
      mapa.set(parte.type, Number.parseInt(parte.value, 10));
    }
  }
  const horaBruta = mapa.get("hour") ?? 0;
  return {
    ano: mapa.get("year") ?? data.getUTCFullYear(),
    mes: mapa.get("month") ?? data.getUTCMonth() + 1,
    dia: mapa.get("day") ?? data.getUTCDate(),
    hora: horaBruta === 24 ? 0 : horaBruta,
    minuto: mapa.get("minute") ?? 0,
    segundo: mapa.get("second") ?? 0,
  };
}

function montarDataSaoPaulo(
  ano: number,
  mes: number,
  dia: number,
  hora: number,
  minuto: number,
  segundo: number,
  ms: number,
): Date {
  // Estima em UTC-3 e ajusta se o fuso local diferir (ex.: histórico de horário de verão).
  const chuteUtc = Date.UTC(ano, mes - 1, dia, hora + 3, minuto, segundo, ms);
  const partes = extrairPartesSp(new Date(chuteUtc));
  const diffMin =
    (Date.UTC(ano, mes - 1, dia, hora, minuto, segundo) -
      Date.UTC(
        partes.ano,
        partes.mes - 1,
        partes.dia,
        partes.hora,
        partes.minuto,
        partes.segundo,
      )) /
    60_000;
  return new Date(chuteUtc + diffMin * 60_000);
}

export function avancarDataPreservandoHorario(
  base: Date,
  regra: RegraRecorrenciaAgenda,
  passo: number,
  nMeses: number | null,
): Date {
  if (passo === 0) {
    return new Date(base.getTime());
  }
  if (regra === "semanal") {
    return new Date(base.getTime() + passo * 7 * 86_400_000);
  }
  const deltaMeses = regra === "mensal" ? passo : passo * (nMeses ?? 1);
  const sp = extrairPartesSp(base);
  const totalMeses = sp.ano * 12 + (sp.mes - 1) + deltaMeses;
  const anoDestino = Math.floor(totalMeses / 12);
  const mesDestino = (((totalMeses % 12) + 12) % 12) + 1;
  const ultimo = ultimoDiaDoMes(anoDestino, mesDestino);
  return montarDataSaoPaulo(
    anoDestino,
    mesDestino,
    Math.min(sp.dia, ultimo),
    sp.hora,
    sp.minuto,
    sp.segundo,
    base.getUTCMilliseconds(),
  );
}

function hashTokenAgenda(tokenBruto: string): string {
  return createHash("sha256").update(tokenBruto, "utf8").digest("hex");
}

@Injectable()
export class AgendaService {
  constructor(
    @Inject(AgendaRepository) private readonly repo: AgendaRepository,
    @Inject(PermissoesService) private readonly permissoes: PermissoesService,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
  ) {}

  async listarEventos(
    query: ListarAgendaEventosQueryInput,
    usuario: { id: number; perfil: PerfilUsuario },
  ) {
    const inicio = query.inicio ? new Date(query.inicio) : undefined;
    const fim = query.fim ? new Date(query.fim) : undefined;
    const dados = await this.repo.listarVisiveisParaUsuario({
      usuarioId: usuario.id,
      perfil: usuario.perfil,
      ...(inicio ? { inicio } : {}),
      ...(fim ? { fim } : {}),
    });
    return { dados, total: dados.length };
  }

  async criar(
    dados: CriarAgendaEventoInput,
    usuario: { id: number; perfil: PerfilUsuario; ip?: string | null },
  ): Promise<{ evento: AgendaEventoDto; ocorrencias: AgendaEventoDto[] }> {
    const donoId = dados.usuario_id ?? usuario.id;
    if (donoId !== usuario.id) {
      const podeGerenciar = await this.permissoes.temPermissao(
        usuario.perfil,
        "produtividade",
        "gerenciar",
      );
      if (!podeGerenciar) {
        throw new DominioErro(
          "SEM_PERMISSAO",
          "Atribuir evento a outro usuário exige permissão de gerência na agenda",
        );
      }
    }

    const db = this.repo.exigirBanco();
    const inicioBase = new Date(dados.inicio);
    const duracaoMs = new Date(dados.fim).getTime() - inicioBase.getTime();
    const qtd = dados.regra_recorrencia ? dados.ocorrencias : 1;
    const serieId = dados.regra_recorrencia ? randomUUID() : null;

    return db.transaction().execute(async (tx) => {
      const dono = await tx
        .selectFrom("usuarios")
        .select("id")
        .where("id", "=", donoId)
        .where("ativo", "=", true)
        .where("deletado_em", "is", null)
        .executeTakeFirst();
      if (!dono) {
        throw new DominioErro("NAO_ENCONTRADO", "Usuário destinatário da agenda não encontrado");
      }

      const idsCriados: number[] = [];
      for (let i = 0; i < qtd; i += 1) {
        const dtInicio = dados.regra_recorrencia
          ? avancarDataPreservandoHorario(
              inicioBase,
              dados.regra_recorrencia,
              i,
              dados.recorrencia_n ?? null,
            )
          : inicioBase;
        const dtFim = new Date(dtInicio.getTime() + duracaoMs);

        const inserido = await tx
          .insertInto("agenda_eventos")
          .values({
            usuario_id: donoId,
            titulo: dados.titulo,
            descricao: dados.descricao ?? null,
            inicio: dtInicio,
            fim: dtFim,
            dia_inteiro: dados.dia_inteiro,
            visibilidade: dados.visibilidade,
            visivel_perfis: sql<string[]>`${dados.visivel_perfis}::text[]`,
            imovel_id: dados.imovel_id ?? null,
            lead_id: dados.lead_id ?? null,
            regra_recorrencia: dados.regra_recorrencia ?? null,
            recorrencia_n: dados.recorrencia_n ?? null,
            serie_id: serieId,
            origem: "manual",
            origem_ref: null,
            criado_por: usuario.id,
          })
          .returning("id")
          .executeTakeFirstOrThrow();

        idsCriados.push(inserido.id);

        if (dados.participante_ids.length > 0) {
          const unicos = [...new Set(dados.participante_ids)];
          await tx
            .insertInto("agenda_participantes")
            .values(unicos.map((uid) => ({ evento_id: inserido.id, usuario_id: uid })))
            .execute();
        }
      }

      const ocorrencias = await this.repo.buscarPorIds(idsCriados, tx);
      const primeiro = ocorrencias[0];
      if (!primeiro) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao carregar evento criado");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: usuario.id,
        ip: usuario.ip ?? null,
        acao: "criar",
        entidade: "agenda_evento",
        entidadeId: String(primeiro.id),
        depois: { titulo: primeiro.titulo, dono_id: donoId, ocorrencias: ocorrencias.length },
      });

      return { evento: primeiro, ocorrencias };
    });
  }

  private async verificarAutorizacaoEdicao(
    donoEventoId: number,
    usuario: { id: number; perfil: PerfilUsuario },
  ): Promise<void> {
    if (donoEventoId === usuario.id) {
      return;
    }
    const podeGerenciar = await this.permissoes.temPermissao(
      usuario.perfil,
      "produtividade",
      "gerenciar",
    );
    if (!podeGerenciar) {
      throw new DominioErro("SEM_PERMISSAO", "Somente o dono ou gerência pode alterar este evento");
    }
  }

  async atualizar(
    id: number,
    dados: AtualizarAgendaEventoInput,
    usuario: { id: number; perfil: PerfilUsuario; ip?: string | null },
  ): Promise<AgendaEventoDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const atual = await tx
        .selectFrom("agenda_eventos")
        .selectAll()
        .where("id", "=", id)
        .forUpdate()
        .executeTakeFirst();
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Evento não encontrado");
      }

      await this.verificarAutorizacaoEdicao(atual.usuario_id, usuario);

      let idsAlvo = [atual.id];
      if (dados.escopo === "esta_e_seguintes" && atual.serie_id) {
        const seguintes = await tx
          .selectFrom("agenda_eventos")
          .select("id")
          .where("serie_id", "=", atual.serie_id)
          .where("inicio", ">=", atual.inicio)
          .execute();
        idsAlvo = seguintes.map((s) => s.id);
      }

      const deltaInicio = dados.inicio
        ? new Date(dados.inicio).getTime() - atual.inicio.getTime()
        : 0;
      const deltaFim = dados.fim ? new Date(dados.fim).getTime() - atual.fim.getTime() : 0;

      for (const alvoId of idsAlvo) {
        const alvoRow =
          alvoId === id
            ? atual
            : await tx
                .selectFrom("agenda_eventos")
                .select(["id", "inicio", "fim"])
                .where("id", "=", alvoId)
                .executeTakeFirstOrThrow();

        const novoInicio = dados.inicio
          ? new Date(alvoRow.inicio.getTime() + deltaInicio)
          : undefined;
        const novoFim = dados.fim ? new Date(alvoRow.fim.getTime() + deltaFim) : undefined;
        const inicioEfetivo = novoInicio ?? alvoRow.inicio;
        const fimEfetivo = novoFim ?? alvoRow.fim;
        if (fimEfetivo.getTime() <= inicioEfetivo.getTime()) {
          throw new DominioErro("VALIDACAO", "A data de fim deve ser posterior à data de início");
        }

        await tx
          .updateTable("agenda_eventos")
          .set({
            ...(dados.titulo !== undefined ? { titulo: dados.titulo } : {}),
            ...(dados.descricao !== undefined ? { descricao: dados.descricao } : {}),
            ...(novoInicio ? { inicio: novoInicio } : {}),
            ...(novoFim ? { fim: novoFim } : {}),
            ...(dados.dia_inteiro !== undefined ? { dia_inteiro: dados.dia_inteiro } : {}),
            ...(dados.visibilidade !== undefined ? { visibilidade: dados.visibilidade } : {}),
            ...(dados.visivel_perfis !== undefined
              ? { visivel_perfis: sql<string[]>`${dados.visivel_perfis}::text[]` }
              : {}),
            atualizado_em: agora,
          })
          .where("id", "=", alvoId)
          .execute();

        if (dados.participante_ids !== undefined) {
          await tx.deleteFrom("agenda_participantes").where("evento_id", "=", alvoId).execute();
          const unicos = [...new Set(dados.participante_ids)];
          if (unicos.length > 0) {
            await tx
              .insertInto("agenda_participantes")
              .values(unicos.map((uid) => ({ evento_id: alvoId, usuario_id: uid })))
              .execute();
          }
        }
      }

      const [dto] = await this.repo.buscarPorIds([id], tx);
      if (!dto) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao recarregar evento");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: usuario.id,
        ip: usuario.ip ?? null,
        acao: "alterar",
        entidade: "agenda_evento",
        entidadeId: String(id),
        depois: { escopo: dados.escopo, afetados: idsAlvo.length },
      });

      return dto;
    });
  }

  async remover(
    id: number,
    escopo: EscopoAgenda,
    usuario: { id: number; perfil: PerfilUsuario; ip?: string | null },
  ): Promise<void> {
    const db = this.repo.exigirBanco();
    await db.transaction().execute(async (tx) => {
      const atual = await tx
        .selectFrom("agenda_eventos")
        .select(["id", "usuario_id", "serie_id", "inicio"])
        .where("id", "=", id)
        .forUpdate()
        .executeTakeFirst();
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Evento não encontrado");
      }

      await this.verificarAutorizacaoEdicao(atual.usuario_id, usuario);

      if (escopo === "esta_e_seguintes" && atual.serie_id) {
        await tx
          .deleteFrom("agenda_eventos")
          .where("serie_id", "=", atual.serie_id)
          .where("inicio", ">=", atual.inicio)
          .execute();
      } else {
        await tx.deleteFrom("agenda_eventos").where("id", "=", id).execute();
      }

      await this.auditoria.registrar(tx, {
        usuarioId: usuario.id,
        ip: usuario.ip ?? null,
        acao: "apagar",
        entidade: "agenda_evento",
        entidadeId: String(id),
        antes: { escopo },
      });
    });
  }

  async revogarEGerarToken(usuarioId: number, ator: AtorComercial = {}) {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();
    const tokenBruto = randomBytes(32).toString("base64url");
    const tokenHash = hashTokenAgenda(tokenBruto);

    await db.transaction().execute(async (tx) => {
      await sql`
        INSERT INTO public.agenda_tokens (usuario_id, token_hash, criado_em, revogado_em)
        VALUES (${usuarioId}, ${tokenHash}, ${agora}, NULL)
        ON CONFLICT (usuario_id)
        DO UPDATE SET
          token_hash = EXCLUDED.token_hash,
          criado_em = EXCLUDED.criado_em,
          revogado_em = NULL
      `.execute(tx);

      await this.auditoria.registrar(tx, {
        usuarioId,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "agenda_token",
        entidadeId: String(usuarioId),
        depois: { rotacionado: true },
      });
    });

    return {
      token: tokenBruto,
      feed_caminho: `/api/v1/agenda/feed/${tokenBruto}.ics`,
    };
  }

  async exportarIcsUsuario(
    query: ListarAgendaEventosQueryInput,
    usuario: { id: number; perfil: PerfilUsuario },
  ): Promise<string> {
    const res = await this.listarEventos(query, usuario);
    const db = this.repo.exigirBanco();
    if (res.dados.length === 0) {
      return gerarCalendarioIcs([], this.relogio.agora());
    }
    const ids = res.dados.map((d) => d.id);
    const brutos = await db
      .selectFrom("agenda_eventos")
      .select(["id", "titulo", "descricao", "inicio", "fim", "atualizado_em"])
      .where("id", "in", ids)
      .orderBy("inicio", "asc")
      .orderBy("id", "asc")
      .execute();

    return gerarCalendarioIcs(brutos, this.relogio.agora());
  }

  async gerarFeedPorToken(tokenParam: string): Promise<string> {
    const db = this.repo.exigirBanco();
    const tokenLimpo = tokenParam.replace(/\.ics$/i, "").trim();
    if (!tokenLimpo) {
      throw new DominioErro("NAO_AUTENTICADO", "Token de agenda inválido");
    }

    const tokenHash = hashTokenAgenda(tokenLimpo);
    const reg = await db
      .selectFrom("agenda_tokens as t")
      .innerJoin("usuarios as u", "u.id", "t.usuario_id")
      .select(["t.usuario_id", "u.ativo", "u.deletado_em"])
      .where("t.token_hash", "=", tokenHash)
      .where("t.revogado_em", "is", null)
      .executeTakeFirst();

    if (!reg?.ativo || reg.deletado_em !== null) {
      throw new DominioErro("NAO_AUTENTICADO", "Token de agenda inválido ou revogado");
    }

    const eventosDono = await this.repo.listarBrutosParaFeedDono(reg.usuario_id);
    return gerarCalendarioIcs(eventosDono, this.relogio.agora());
  }
}
