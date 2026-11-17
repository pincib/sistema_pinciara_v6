import { Inject, Injectable } from "@nestjs/common";
import type {
  AtualizarGarantiaInput,
  CriarGarantiaInput,
  StatusGarantia,
  TipoGarantia,
} from "@pinciara/shared";
import { type Kysely, type Selectable, sql, type Transaction } from "kysely";
import type { BancoDados, GarantiasTabela } from "../../db/types.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";

export interface GarantiaDto {
  id: number;
  contrato_id: number;
  tipo: TipoGarantia;
  status: StatusGarantia;
  fiador_pessoa_id: number | null;
  fiador_nome: string | null;
  valor_centavos: string | null;
  apolice_ou_titulo: string | null;
  seguradora: string | null;
  observacoes: string | null;
  aviso_regra: string | null;
  versao: number;
  criado_em: string;
  atualizado_em: string;
}

export interface PendenciaGarantiaDto {
  contrato_id: number;
  contrato_codigo: string;
  contrato_status: string;
  imovel_id: number;
  imovel_codigo: string;
  garantia_id: number | null;
  garantia_tipo: TipoGarantia | null;
  garantia_status: StatusGarantia | null;
  motivo: string;
}

@Injectable()
export class GarantiasRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível");
    }
    return this.db;
  }

  private async mapearDto(
    row: Selectable<GarantiasTabela>,
    conn: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<GarantiaDto> {
    let fiadorNome: string | null = null;
    if (row.fiador_pessoa_id !== null) {
      const f = await conn
        .selectFrom("pessoas")
        .select("nome")
        .where("id", "=", row.fiador_pessoa_id)
        .executeTakeFirst();
      fiadorNome = f?.nome ?? null;
    }

    return {
      id: row.id,
      contrato_id: row.contrato_id,
      tipo: row.tipo,
      status: row.status,
      fiador_pessoa_id: row.fiador_pessoa_id,
      fiador_nome: fiadorNome,
      valor_centavos: row.valor_centavos !== null ? row.valor_centavos.toString() : null,
      apolice_ou_titulo: row.apolice_ou_titulo,
      seguradora: row.seguradora,
      observacoes: row.observacoes,
      aviso_regra: row.tipo === "caucao" ? "regra a definir" : null,
      versao: row.versao,
      criado_em: row.criado_em.toISOString(),
      atualizado_em: row.atualizado_em.toISOString(),
    };
  }

  async buscarPorId(
    id: number,
    conn?: Kysely<BancoDados> | Transaction<BancoDados>,
    travar = false,
  ): Promise<GarantiaDto | null> {
    const c = conn ?? this.exigirBanco();
    let q = c.selectFrom("garantias").selectAll().where("id", "=", id);
    if (travar) {
      q = q.forUpdate();
    }
    const row = await q.executeTakeFirst();
    if (!row) return null;
    return this.mapearDto(row, c);
  }

  async verificarFiadorElegivel(
    pessoaId: number,
    tx: Transaction<BancoDados>,
  ): Promise<{ encontrado: boolean; pendente: boolean; temPapelFiador: boolean }> {
    const pessoa = await tx
      .selectFrom("pessoas")
      .select(["id", "pendente"])
      .where("id", "=", pessoaId)
      .where("deletado_em", "is", null)
      .executeTakeFirst();
    if (!pessoa) {
      return { encontrado: false, pendente: false, temPapelFiador: false };
    }
    const papel = await tx
      .selectFrom("pessoa_papeis")
      .select("papel")
      .where("pessoa_id", "=", pessoaId)
      .where("papel", "=", "fiador")
      .executeTakeFirst();
    return {
      encontrado: true,
      pendente: pessoa.pendente,
      temPapelFiador: Boolean(papel),
    };
  }

  async inserir(
    contratoId: number,
    dados: CriarGarantiaInput & { statusFinal: StatusGarantia; criadoPor: number | null },
    tx: Transaction<BancoDados>,
  ): Promise<GarantiaDto> {
    const row = await tx
      .insertInto("garantias")
      .values({
        contrato_id: contratoId,
        tipo: dados.tipo,
        status: dados.statusFinal,
        fiador_pessoa_id: dados.fiador_pessoa_id ?? null,
        valor_centavos: dados.valor_centavos ?? null,
        apolice_ou_titulo: dados.apolice_ou_titulo ?? null,
        seguradora: dados.seguradora ?? null,
        observacoes: dados.observacoes ?? null,
        criado_por: dados.criadoPor,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return this.mapearDto(row, tx);
  }

  async atualizarComVersao(
    id: number,
    dados: AtualizarGarantiaInput,
    tx: Transaction<BancoDados>,
  ): Promise<GarantiaDto | null> {
    const patch: Record<string, unknown> = { atualizado_em: new Date() };
    if (dados.tipo !== undefined) patch.tipo = dados.tipo;
    if (dados.status !== undefined) patch.status = dados.status;
    if (dados.fiador_pessoa_id !== undefined) patch.fiador_pessoa_id = dados.fiador_pessoa_id;
    if (dados.valor_centavos !== undefined) patch.valor_centavos = dados.valor_centavos;
    if (dados.apolice_ou_titulo !== undefined) patch.apolice_ou_titulo = dados.apolice_ou_titulo;
    if (dados.seguradora !== undefined) patch.seguradora = dados.seguradora;
    if (dados.observacoes !== undefined) patch.observacoes = dados.observacoes;

    const row = await tx
      .updateTable("garantias")
      .set(patch)
      .where("id", "=", id)
      .where("versao", "=", dados.versao)
      .returningAll()
      .executeTakeFirst();
    if (!row) return null;
    return this.mapearDto(row, tx);
  }

  async sincronizarFiadorContrato(contratoId: number, tx: Transaction<BancoDados>): Promise<void> {
    const ativo = await tx
      .selectFrom("garantias")
      .select("fiador_pessoa_id")
      .where("contrato_id", "=", contratoId)
      .where("tipo", "=", "fiador")
      .where("status", "in", ["ativa", "pendente"])
      .orderBy("id", "desc")
      .executeTakeFirst();

    await tx
      .updateTable("contratos")
      .set({
        fiador_id: ativo?.fiador_pessoa_id ?? null,
        atualizado_em: new Date(),
      })
      .where("id", "=", contratoId)
      .executeTakeFirst();
  }

  async listarPendencias(): Promise<PendenciaGarantiaDto[]> {
    const db = this.exigirBanco();
    const res = await sql<{
      contrato_id: number;
      contrato_codigo: string;
      contrato_status: string;
      imovel_id: number;
      imovel_codigo: string;
      garantia_id: number | null;
      garantia_tipo: TipoGarantia | null;
      garantia_status: StatusGarantia | null;
    }>`
      SELECT
        c.id AS contrato_id,
        c.codigo AS contrato_codigo,
        c.status AS contrato_status,
        i.id AS imovel_id,
        i.codigo AS imovel_codigo,
        gp.id AS garantia_id,
        gp.tipo AS garantia_tipo,
        gp.status AS garantia_status
      FROM public.contratos c
      JOIN public.imoveis i ON i.id = c.imovel_id
      LEFT JOIN LATERAL (
        SELECT g.id, g.tipo, g.status
        FROM public.garantias g
        WHERE g.contrato_id = c.id AND g.status = 'pendente'
        ORDER BY g.id DESC
        LIMIT 1
      ) gp ON true
      WHERE c.deletado_em IS NULL
        AND c.status IN ('pendente', 'ativo', 'em_renovacao')
        AND NOT EXISTS (
          SELECT 1
          FROM public.garantias ga
          WHERE ga.contrato_id = c.id
            AND ga.status = 'ativa'
            AND ga.tipo <> 'sem_garantia'
        )
      ORDER BY c.id DESC
    `.execute(db);

    return res.rows.map((r) => ({
      ...r,
      motivo:
        r.garantia_id === null
          ? "Contrato sem garantia cadastrada"
          : `Garantia ${r.garantia_tipo ?? ""} aguardando regularização`,
    }));
  }
}
