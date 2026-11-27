import { Inject, Injectable } from "@nestjs/common";
import {
  DominioErro,
  type EstadoManutencao,
  type FiltroManutencoesInput,
  type PrioridadeManutencao,
  type ResponsavelCustoManutencao,
} from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { escaparLike } from "../../shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface OrcamentoManutencaoDto {
  id: number;
  manutencao_id: number;
  fornecedor_pessoa_id: number;
  fornecedor_nome: string;
  valor_centavos: string;
  descricao: string | null;
  aprovado: boolean;
  aprovado_por: "sistema" | "proprietario" | null;
  justificativa: string | null;
  aprovado_em: string | null;
  criado_em: string;
}

export interface ManutencaoDto {
  id: number;
  codigo: string;
  imovel_id: number;
  imovel_codigo: string;
  contrato_id: number | null;
  categoria: string;
  descricao: string;
  prioridade: PrioridadeManutencao;
  responsavel_custo: ResponsavelCustoManutencao;
  estado: EstadoManutencao;
  teto_aplicado_centavos: string;
  prestador_id: number | null;
  prestador_nome: string | null;
  despesa_id: number | null;
  cobranca_id: number | null;
  recorrente: boolean;
  observacoes: string | null;
  orcamentos: OrcamentoManutencaoDto[];
  versao: number;
  criado_por: number | null;
  criado_em: string;
  atualizado_em: string;
  deletado_em: string | null;
}

@Injectable()
export class ManutencoesRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new DominioErro("ERRO_INTERNO", "Banco de dados indisponível");
    }
    return this.db;
  }

  async contarRecentesMesmaCategoria(
    imovelId: number,
    categoria: string,
    desde: Date,
    tx: Transaction<BancoDados>,
  ): Promise<number> {
    const row = await tx
      .selectFrom("manutencoes")
      .select(sql<number>`count(*)::int`.as("total"))
      .where("imovel_id", "=", imovelId)
      .where(sql<string>`lower(categoria)`, "=", categoria.trim().toLowerCase())
      .where("deletado_em", "is", null)
      .where("estado", "<>", "cancelada")
      .where("criado_em", ">=", desde)
      .executeTakeFirst();
    return row?.total ?? 0;
  }

  private async carregarPorIds(
    ids: number[],
    conn: Kysely<BancoDados> | Transaction<BancoDados>,
    incluirDeletado = false,
  ): Promise<ManutencaoDto[]> {
    if (ids.length === 0) {
      return [];
    }
    let q = conn
      .selectFrom("manutencoes as m")
      .innerJoin("imoveis as im", "im.id", "m.imovel_id")
      .leftJoin("pessoas as pr", "pr.id", "m.prestador_id")
      .select([
        "m.id",
        "m.codigo",
        "m.imovel_id",
        "im.codigo as imovel_codigo",
        "m.contrato_id",
        "m.categoria",
        "m.descricao",
        "m.prioridade",
        "m.responsavel_custo",
        "m.estado",
        "m.teto_aplicado_centavos",
        "m.prestador_id",
        "pr.nome as prestador_nome",
        "m.despesa_id",
        "m.cobranca_id",
        "m.recorrente",
        "m.observacoes",
        "m.versao",
        "m.criado_por",
        "m.criado_em",
        "m.atualizado_em",
        "m.deletado_em",
      ])
      .where("m.id", "in", ids);

    if (!incluirDeletado) {
      q = q.where("m.deletado_em", "is", null);
    }

    const [rows, orcamentosRows] = await Promise.all([
      q.execute(),
      conn
        .selectFrom("manutencao_orcamentos as o")
        .innerJoin("pessoas as f", "f.id", "o.fornecedor_pessoa_id")
        .select([
          "o.id",
          "o.manutencao_id",
          "o.fornecedor_pessoa_id",
          "f.nome as fornecedor_nome",
          "o.valor_centavos",
          "o.descricao",
          "o.aprovado",
          "o.aprovado_por",
          "o.justificativa",
          "o.aprovado_em",
          "o.criado_em",
        ])
        .where("o.manutencao_id", "in", ids)
        .orderBy("o.id", "desc")
        .execute(),
    ]);

    const orcPorManutencao = new Map<number, ManutencaoDto["orcamentos"]>();
    for (const o of orcamentosRows) {
      const lista = orcPorManutencao.get(o.manutencao_id) ?? [];
      lista.push({
        id: o.id,
        manutencao_id: o.manutencao_id,
        fornecedor_pessoa_id: o.fornecedor_pessoa_id,
        fornecedor_nome: o.fornecedor_nome,
        valor_centavos: String(o.valor_centavos),
        descricao: o.descricao,
        aprovado: o.aprovado,
        aprovado_por: o.aprovado_por,
        justificativa: o.justificativa,
        aprovado_em: o.aprovado_em ? o.aprovado_em.toISOString() : null,
        criado_em: o.criado_em.toISOString(),
      });
      orcPorManutencao.set(o.manutencao_id, lista);
    }

    const dtoPorId = new Map<number, ManutencaoDto>();
    for (const row of rows) {
      dtoPorId.set(row.id, {
        id: row.id,
        codigo: row.codigo,
        imovel_id: row.imovel_id,
        imovel_codigo: row.imovel_codigo,
        contrato_id: row.contrato_id,
        categoria: row.categoria,
        descricao: row.descricao,
        prioridade: row.prioridade,
        responsavel_custo: row.responsavel_custo,
        estado: row.estado,
        teto_aplicado_centavos: String(row.teto_aplicado_centavos),
        prestador_id: row.prestador_id,
        prestador_nome: row.prestador_nome,
        despesa_id: row.despesa_id,
        cobranca_id: row.cobranca_id,
        recorrente: row.recorrente,
        observacoes: row.observacoes,
        orcamentos: orcPorManutencao.get(row.id) ?? [],
        versao: row.versao,
        criado_por: row.criado_por,
        criado_em: row.criado_em.toISOString(),
        atualizado_em: row.atualizado_em.toISOString(),
        deletado_em: row.deletado_em ? row.deletado_em.toISOString() : null,
      });
    }

    return ids.map((id) => dtoPorId.get(id)).filter((d): d is ManutencaoDto => d !== undefined);
  }

  async buscarPorId(
    id: number,
    executor?: Kysely<BancoDados> | Transaction<BancoDados>,
    incluirDeletado = false,
  ): Promise<ManutencaoDto | null> {
    const conn = executor ?? this.exigirBanco();
    const lista = await this.carregarPorIds([id], conn, incluirDeletado);
    return lista[0] ?? null;
  }

  async listar(filtros: FiltroManutencoesInput) {
    const db = this.exigirBanco();
    const aplicarFiltros = <T extends ReturnType<typeof db.selectFrom<"manutencoes">>>(qb: T) => {
      let q = qb;
      q = filtros.lixeira
        ? (q.where("deletado_em", "is not", null) as T)
        : (q.where("deletado_em", "is", null) as T);
      if (filtros.imovel_id) {
        q = q.where("imovel_id", "=", filtros.imovel_id) as T;
      }
      if (filtros.contrato_id) {
        q = q.where("contrato_id", "=", filtros.contrato_id) as T;
      }
      if (filtros.estado) {
        q = q.where("estado", "=", filtros.estado) as T;
      }
      if (filtros.prioridade) {
        q = q.where("prioridade", "=", filtros.prioridade) as T;
      }
      if (filtros.q) {
        const termo = `%${escaparLike(filtros.q.toLowerCase())}%`;
        q = q.where((eb) =>
          eb.or([
            eb(sql<boolean>`lower(codigo) LIKE ${termo} ESCAPE '\\'`, "=", true),
            eb(sql<boolean>`lower(descricao) LIKE ${termo} ESCAPE '\\'`, "=", true),
            eb(sql<boolean>`lower(categoria) LIKE ${termo} ESCAPE '\\'`, "=", true),
          ]),
        ) as T;
      }
      return q;
    };

    const contagem = await aplicarFiltros(db.selectFrom("manutencoes"))
      .select(sql<number>`count(*)::int`.as("total"))
      .executeTakeFirst();

    const offset = (filtros.pagina - 1) * filtros.limite;
    const ids = await aplicarFiltros(db.selectFrom("manutencoes"))
      .select("id")
      .orderBy("id", "desc")
      .limit(filtros.limite)
      .offset(offset)
      .execute();

    const dados = await this.carregarPorIds(
      ids.map((item) => item.id),
      db,
      filtros.lixeira,
    );

    return {
      dados,
      pagina: filtros.pagina,
      limite: filtros.limite,
      total: contagem?.total ?? 0,
    };
  }
}
