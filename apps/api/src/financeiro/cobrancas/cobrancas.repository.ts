import { Inject, Injectable } from "@nestjs/common";
import type {
  AdicionarRubricaInput,
  FiltroCobrancasInput,
  StatusCobranca,
  TipoItemCobranca,
} from "@pinciara/shared";
import { type Kysely, type Selectable, sql, type Transaction } from "kysely";
import type { BancoDados, CobrancaItensTabela, CobrancasTabela } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

export interface CobrancaItemDto {
  id: number;
  cobranca_id: number;
  tipo: TipoItemCobranca;
  descricao: string;
  valor_centavos: string;
  repassavel: boolean;
  recobrado_de_despesa_id: number | null;
  criado_em: string;
}

export interface CobrancaDto {
  id: number;
  contrato_id: number;
  contrato_codigo: string;
  imovel_id: number;
  imovel_codigo: string;
  competencia: string;
  vencimento_base: string;
  vencimento_efetivo: string;
  valor_nominal_centavos: string;
  pro_rata: boolean;
  dias_vigencia: number;
  dias_mes: number;
  status: StatusCobranca;
  observacoes: string | null;
  versao: number;
  criado_em: string;
  atualizado_em: string;
  itens: CobrancaItemDto[];
  baixas: unknown[];
}

export interface ContratoParaCobrancaRow {
  id: number;
  codigo: string;
  imovel_id: number;
  inicio: string;
  fim: string;
  dia_vencimento: number;
  aluguel_centavos: bigint;
}

function mapearItem(row: Selectable<CobrancaItensTabela>): CobrancaItemDto {
  return {
    id: row.id,
    cobranca_id: row.cobranca_id,
    tipo: row.tipo,
    descricao: row.descricao,
    valor_centavos: row.valor_centavos.toString(),
    repassavel: row.repassavel,
    recobrado_de_despesa_id: row.recobrado_de_despesa_id,
    criado_em: row.criado_em.toISOString(),
  };
}

@Injectable()
export class CobrancasRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível");
    }
    return this.db;
  }

  private async carregarCobrancasPorIds(
    conn: Kysely<BancoDados> | Transaction<BancoDados>,
    ids: number[],
  ): Promise<CobrancaDto[]> {
    if (ids.length === 0) {
      return [];
    }
    const bases: Selectable<CobrancasTabela>[] = await conn
      .selectFrom("cobrancas")
      .selectAll()
      .where("id", "in", ids)
      .execute();
    if (bases.length === 0) {
      return [];
    }

    const contratoIds = [...new Set(bases.map((b) => b.contrato_id))];
    const [ctRows, itensRows, temBaixas] = await Promise.all([
      conn
        .selectFrom("contratos as c")
        .innerJoin("imoveis as i", "i.id", "c.imovel_id")
        .select([
          "c.id as contrato_id",
          "c.codigo as contrato_codigo",
          "i.id as imovel_id",
          "i.codigo as imovel_codigo",
        ])
        .where("c.id", "in", contratoIds)
        .execute(),
      conn
        .selectFrom("cobranca_itens")
        .selectAll()
        .where("cobranca_id", "in", ids)
        .orderBy("id", "asc")
        .execute(),
      sql<{ reg: string | null }>`SELECT to_regclass('public.baixas')::text AS reg`.execute(conn),
    ]);

    const baixasPorCobranca = new Map<number, unknown[]>();
    if (temBaixas.rows[0]?.reg) {
      const bRows = await conn
        .selectFrom("baixas")
        .selectAll()
        .where("cobranca_id", "in", ids)
        .orderBy("id", "asc")
        .execute();
      for (const r of bRows) {
        const lista = baixasPorCobranca.get(r.cobranca_id) ?? [];
        lista.push({
          ...r,
          valor_nominal_centavos: r.valor_nominal_centavos.toString(),
          multa_centavos: r.multa_centavos.toString(),
          juros_centavos: r.juros_centavos.toString(),
          total_devido_centavos: r.total_devido_centavos.toString(),
          valor_pago_centavos: r.valor_pago_centavos.toString(),
          excedente_centavos: r.excedente_centavos.toString(),
          estornado_em: r.estornado_em ? r.estornado_em.toISOString() : null,
          criado_em: r.criado_em.toISOString(),
        });
        baixasPorCobranca.set(r.cobranca_id, lista);
      }
    }

    const ctPorId = new Map(ctRows.map((c) => [c.contrato_id, c]));
    const itensPorCobranca = new Map<number, ReturnType<typeof mapearItem>[]>();
    for (const item of itensRows) {
      const lista = itensPorCobranca.get(item.cobranca_id) ?? [];
      lista.push(mapearItem(item));
      itensPorCobranca.set(item.cobranca_id, lista);
    }

    const dtoPorId = new Map<number, CobrancaDto>();
    for (const base of bases) {
      const ct = ctPorId.get(base.contrato_id);
      dtoPorId.set(base.id, {
        id: base.id,
        contrato_id: base.contrato_id,
        contrato_codigo: ct?.contrato_codigo ?? "",
        imovel_id: ct?.imovel_id ?? 0,
        imovel_codigo: ct?.imovel_codigo ?? "",
        competencia: base.competencia,
        vencimento_base: base.vencimento_base,
        vencimento_efetivo: base.vencimento_efetivo,
        valor_nominal_centavos: base.valor_nominal_centavos.toString(),
        pro_rata: base.pro_rata,
        dias_vigencia: base.dias_vigencia,
        dias_mes: base.dias_mes,
        status: base.status,
        observacoes: base.observacoes,
        versao: base.versao,
        criado_em: base.criado_em.toISOString(),
        atualizado_em: base.atualizado_em.toISOString(),
        itens: itensPorCobranca.get(base.id) ?? [],
        baixas: baixasPorCobranca.get(base.id) ?? [],
      });
    }

    return ids.map((id) => dtoPorId.get(id)).filter((d): d is CobrancaDto => d !== undefined);
  }

  private async carregarCobranca(
    conn: Kysely<BancoDados> | Transaction<BancoDados>,
    id: number,
  ): Promise<CobrancaDto | null> {
    const lista = await this.carregarCobrancasPorIds(conn, [id]);
    return lista[0] ?? null;
  }

  async buscarPorId(
    id: number,
    conn?: Kysely<BancoDados> | Transaction<BancoDados>,
    travar = false,
  ): Promise<CobrancaDto | null> {
    const c = conn ?? this.exigirBanco();
    if (travar) {
      await c
        .selectFrom("cobrancas")
        .select("id")
        .where("id", "=", id)
        .forUpdate()
        .executeTakeFirst();
    }
    return this.carregarCobranca(c, id);
  }

  async listarContratosElegiveisCompetencia(
    mesInicioIso: string,
    mesFimIso: string,
    conn: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<ContratoParaCobrancaRow[]> {
    const res = await sql<ContratoParaCobrancaRow>`
      SELECT c.id, c.codigo, c.imovel_id, c.inicio, c.fim, c.dia_vencimento, c.aluguel_centavos
      FROM public.contratos c
      JOIN public.imoveis i ON i.id = c.imovel_id
      WHERE c.deletado_em IS NULL
        AND c.status IN ('ativo', 'em_renovacao')
        AND c.inicio <= ${mesFimIso}
        AND c.fim >= ${mesInicioIso}
        AND i.deletado_em IS NULL
        AND i.pendente = false
        AND NOT EXISTS (
          SELECT 1
          FROM public.contrato_inquilinos ci
          JOIN public.pessoas p ON p.id = ci.pessoa_id
          WHERE ci.contrato_id = c.id
            AND ci.ativo = true
            AND (p.deletado_em IS NOT NULL OR p.pendente = true)
        )
      ORDER BY c.id ASC
    `.execute(conn);
    return res.rows;
  }

  async tentarInserirCobrancaIdempotente(
    dados: {
      contratoId: number;
      competencia: string;
      vencimentoBase: string;
      vencimentoEfetivo: string;
      valorAluguelCentavos: bigint;
      proRata: boolean;
      diasVigencia: number;
      diasMes: number;
      criadoPor: number | null;
    },
    tx: Transaction<BancoDados>,
  ): Promise<{ criada: boolean; id: number }> {
    const inserted = await sql<{ id: number }>`
      INSERT INTO public.cobrancas (
        contrato_id,
        competencia,
        vencimento_base,
        vencimento_efetivo,
        valor_nominal_centavos,
        pro_rata,
        dias_vigencia,
        dias_mes,
        status,
        criado_por
      ) VALUES (
        ${dados.contratoId},
        ${dados.competencia},
        ${dados.vencimentoBase},
        ${dados.vencimentoEfetivo},
        ${dados.valorAluguelCentavos.toString()},
        ${dados.proRata},
        ${dados.diasVigencia},
        ${dados.diasMes},
        'aberta',
        ${dados.criadoPor}
      )
      ON CONFLICT (contrato_id, competencia) DO NOTHING
      RETURNING id
    `.execute(tx);

    const row = inserted.rows[0];
    if (row) {
      await tx
        .insertInto("cobranca_itens")
        .values({
          cobranca_id: row.id,
          tipo: "aluguel",
          descricao: dados.proRata
            ? `Aluguel proporcional ${dados.competencia} (${dados.diasVigencia}/${dados.diasMes} dias)`
            : `Aluguel ${dados.competencia}`,
          valor_centavos: dados.valorAluguelCentavos.toString(),
          repassavel: true,
          recobrado_de_despesa_id: null,
          criado_por: dados.criadoPor,
        })
        .execute();

      const temDespesas = await sql<{ reg: string | null }>`
        SELECT to_regclass('public.despesas')::text AS reg
      `.execute(tx);
      if (temDespesas.rows[0]?.reg) {
        const recobrancas = await tx
          .selectFrom("despesas")
          .select(["id", "descricao", "valor_centavos"])
          .where("contrato_id", "=", dados.contratoId)
          .where("competencia", "=", dados.competencia)
          .where("recobrar", "=", true)
          .where("status", "<>", "cancelada")
          .orderBy("id", "asc")
          .execute();

        let totalRecobranca = 0n;
        for (const d of recobrancas) {
          await tx
            .insertInto("cobranca_itens")
            .values({
              cobranca_id: row.id,
              tipo: "recobranca_despesa",
              descricao: `Recobrança: ${d.descricao}`,
              valor_centavos: d.valor_centavos.toString(),
              repassavel: false,
              recobrado_de_despesa_id: d.id,
              criado_por: dados.criadoPor,
            })
            .execute();
          totalRecobranca += BigInt(d.valor_centavos);
        }

        if (totalRecobranca > 0n) {
          await tx
            .updateTable("cobrancas")
            .set({
              valor_nominal_centavos: (dados.valorAluguelCentavos + totalRecobranca).toString(),
            })
            .where("id", "=", row.id)
            .execute();
        }
      }

      return { criada: true, id: row.id };
    }

    const existente = await tx
      .selectFrom("cobrancas")
      .select("id")
      .where("contrato_id", "=", dados.contratoId)
      .where("competencia", "=", dados.competencia)
      .executeTakeFirstOrThrow();

    return { criada: false, id: existente.id };
  }

  async adicionarRubricaERecalcularTotal(
    cobrancaId: number,
    dados: AdicionarRubricaInput & {
      criadoPor: number | null;
      recobradoDeDespesaId?: number | null;
    },
    tx: Transaction<BancoDados>,
  ): Promise<CobrancaDto> {
    await tx
      .insertInto("cobranca_itens")
      .values({
        cobranca_id: cobrancaId,
        tipo: dados.tipo,
        descricao: dados.descricao,
        valor_centavos: dados.valor_centavos,
        repassavel: dados.repassavel,
        recobrado_de_despesa_id: dados.recobradoDeDespesaId ?? null,
        criado_por: dados.criadoPor,
      })
      .execute();

    const somaRes = await sql<{ soma: bigint }>`
      SELECT coalesce(sum(valor_centavos), 0)::bigint AS soma
      FROM public.cobranca_itens
      WHERE cobranca_id = ${cobrancaId}
    `.execute(tx);
    const novoTotal = somaRes.rows[0]?.soma ?? 0n;
    const totalClamped = novoTotal < 0n ? 0n : novoTotal;

    await tx
      .updateTable("cobrancas")
      .set({
        valor_nominal_centavos: totalClamped.toString(),
        atualizado_em: new Date(),
      })
      .where("id", "=", cobrancaId)
      .executeTakeFirstOrThrow();

    const dto = await this.carregarCobranca(tx, cobrancaId);
    if (!dto) {
      throw new Error("Cobrança não encontrada após adicionar rubrica");
    }
    return dto;
  }

  async listar(filtros: FiltroCobrancasInput) {
    const db = this.exigirBanco();

    const aplicar = <T extends ReturnType<typeof db.selectFrom<"cobrancas">>>(query: T): T => {
      let q = query;
      if (filtros.competencia) {
        q = q.where("competencia", "=", filtros.competencia) as T;
      }
      if (filtros.status) {
        q = q.where("status", "=", filtros.status) as T;
      }
      if (filtros.contratoId !== undefined) {
        q = q.where("contrato_id", "=", filtros.contratoId) as T;
      }
      if (filtros.imovelId !== undefined) {
        const imId = filtros.imovelId;
        q = q.where(
          sql<boolean>`EXISTS (SELECT 1 FROM public.contratos c WHERE c.id = cobrancas.contrato_id AND c.imovel_id = ${imId})`,
          "=",
          true,
        ) as T;
      }
      return q;
    };

    const contagem = await aplicar(db.selectFrom("cobrancas"))
      .select(sql<number>`count(*)::int`.as("total"))
      .executeTakeFirst();

    const offset = (filtros.pagina - 1) * filtros.limite;
    const ids = await aplicar(db.selectFrom("cobrancas"))
      .select("id")
      .orderBy("competencia", "desc")
      .orderBy("id", "desc")
      .limit(filtros.limite)
      .offset(offset)
      .execute();

    const dados = await this.carregarCobrancasPorIds(
      db,
      ids.map((r) => r.id),
    );

    return {
      dados,
      pagina: filtros.pagina,
      limite: filtros.limite,
      total: contagem?.total ?? 0,
    };
  }
}
