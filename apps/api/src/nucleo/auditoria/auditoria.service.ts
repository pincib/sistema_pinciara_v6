import { Inject, Injectable } from "@nestjs/common";
import type { FiltroAuditoriaInput } from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import {
  type EventoAuditoriaEntrada,
  type ResultadoVerificacaoAuditoria,
  registrarEventoAuditoria,
  verificarCadeiaAuditoria,
} from "./auditoria.hash.js";

export interface AtorAuditoria {
  usuarioId?: number | null | undefined;
  ip?: string | null | undefined;
}

export interface RegistroAuditoriaDto {
  id: string;
  criado_em: string;
  usuario_id: number | null;
  ip: string | null;
  acao: string;
  entidade: string;
  entidade_id: string | null;
  antes: unknown;
  depois: unknown;
  hash_anterior: string;
  hash: string;
}

@Injectable()
export class AuditoriaService {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
  ) {}

  private exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível em AuditoriaService");
    }
    return this.db;
  }

  async registrar(
    executor: Kysely<BancoDados> | Transaction<BancoDados>,
    evento: EventoAuditoriaEntrada,
  ): Promise<void> {
    await registrarEventoAuditoria(executor, {
      ...evento,
      criadoEm: evento.criadoEm ?? this.relogio.agora(),
    });
  }

  async verificarCadeia(): Promise<ResultadoVerificacaoAuditoria> {
    return verificarCadeiaAuditoria(this.exigirBanco());
  }

  async listar(filtros: FiltroAuditoriaInput): Promise<{
    dados: RegistroAuditoriaDto[];
    pagina: number;
    limite: number;
    total: number;
  }> {
    const db = this.exigirBanco();
    const aplicarFiltros = <T extends ReturnType<typeof db.selectFrom<"auditoria">>>(qb: T) => {
      let q = qb;
      if (filtros.entidade) {
        q = q.where("entidade", "=", filtros.entidade) as T;
      }
      if (filtros.entidadeId) {
        q = q.where("entidade_id", "=", filtros.entidadeId) as T;
      }
      if (filtros.usuarioId !== undefined) {
        q = q.where("usuario_id", "=", filtros.usuarioId) as T;
      }
      if (filtros.acao) {
        q = q.where("acao", "=", filtros.acao) as T;
      }
      if (filtros.inicio) {
        q = q.where("criado_em", ">=", new Date(filtros.inicio)) as T;
      }
      if (filtros.fim) {
        q = q.where("criado_em", "<=", new Date(filtros.fim)) as T;
      }
      return q;
    };

    const contagem = await aplicarFiltros(db.selectFrom("auditoria"))
      .select(sql<number>`count(*)::int`.as("total"))
      .executeTakeFirst();

    const offset = (filtros.pagina - 1) * filtros.limite;
    const linhas = await aplicarFiltros(db.selectFrom("auditoria"))
      .selectAll()
      .orderBy("id", "desc")
      .limit(filtros.limite)
      .offset(offset)
      .execute();

    return {
      dados: linhas.map((l) => ({
        id: l.id.toString(),
        criado_em: l.criado_em.toISOString(),
        usuario_id: l.usuario_id,
        ip: l.ip,
        acao: l.acao,
        entidade: l.entidade,
        entidade_id: l.entidade_id,
        antes: l.antes,
        depois: l.depois,
        hash_anterior: l.hash_anterior,
        hash: l.hash,
      })),
      pagina: filtros.pagina,
      limite: filtros.limite,
      total: contagem?.total ?? 0,
    };
  }
}
