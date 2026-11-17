import { Inject, Injectable } from "@nestjs/common";
import type {
  DefinicaoCampoPersonalizado,
  TipoCampoPersonalizado,
  TipoRegistroCampo,
} from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

const TABELA_POR_TIPO_REGISTRO: Record<TipoRegistroCampo, string> = {
  imovel: "imoveis",
  pessoa: "pessoas",
  lead: "leads",
  contrato: "contratos",
  tabela_livre: "tabela_livre_linhas",
};

type LinhaCampo = {
  id: number;
  tipo_registro: TipoRegistroCampo;
  chave: string;
  rotulo: string;
  tipo_campo: TipoCampoPersonalizado;
  opcoes: unknown | null;
  obrigatorio: boolean;
  ativo: boolean;
  criado_em: Date;
  atualizado_em: Date;
};

export interface CampoPersonalizadoDto extends DefinicaoCampoPersonalizado {
  criado_em: string;
  atualizado_em: string;
}

function mapearLinha(linha: LinhaCampo): CampoPersonalizadoDto {
  return {
    id: linha.id,
    tipo_registro: linha.tipo_registro,
    chave: linha.chave,
    rotulo: linha.rotulo,
    tipo_campo: linha.tipo_campo,
    opcoes: Array.isArray(linha.opcoes) ? (linha.opcoes as string[]) : null,
    obrigatorio: linha.obrigatorio,
    ativo: linha.ativo,
    criado_em: linha.criado_em.toISOString(),
    atualizado_em: linha.atualizado_em.toISOString(),
  };
}

@Injectable()
export class CamposPersonalizadosRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível em CamposPersonalizadosRepository");
    }
    return this.db;
  }

  async listar(filtros: {
    tipo?: TipoRegistroCampo | undefined;
    apenasAtivos?: boolean | undefined;
  }): Promise<CampoPersonalizadoDto[]> {
    let query = this.exigirBanco().selectFrom("campos_personalizados").selectAll();
    if (filtros.tipo) {
      query = query.where("tipo_registro", "=", filtros.tipo);
    }
    if (filtros.apenasAtivos) {
      query = query.where("ativo", "=", true);
    }
    const linhas = await query.orderBy("tipo_registro", "asc").orderBy("id", "asc").execute();
    return linhas.map(mapearLinha);
  }

  async buscarPorId(
    id: number,
    executor?: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<CampoPersonalizadoDto | null> {
    const db = executor ?? this.exigirBanco();
    const linha = await db
      .selectFrom("campos_personalizados")
      .selectAll()
      .where("id", "=", id)
      .executeTakeFirst();
    return linha ? mapearLinha(linha) : null;
  }

  async buscarPorChave(
    tipoRegistro: TipoRegistroCampo,
    chave: string,
    executor?: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<CampoPersonalizadoDto | null> {
    const db = executor ?? this.exigirBanco();
    const linha = await db
      .selectFrom("campos_personalizados")
      .selectAll()
      .where("tipo_registro", "=", tipoRegistro)
      .where("chave", "=", chave)
      .executeTakeFirst();
    return linha ? mapearLinha(linha) : null;
  }

  async inserir(
    dados: {
      tipo_registro: TipoRegistroCampo;
      chave: string;
      rotulo: string;
      tipo_campo: TipoCampoPersonalizado;
      opcoes: readonly string[] | null;
      obrigatorio: boolean;
    },
    tx: Transaction<BancoDados>,
  ): Promise<CampoPersonalizadoDto> {
    const inserido = await tx
      .insertInto("campos_personalizados")
      .values({
        tipo_registro: dados.tipo_registro,
        chave: dados.chave,
        rotulo: dados.rotulo,
        tipo_campo: dados.tipo_campo,
        opcoes: dados.opcoes ? JSON.stringify(dados.opcoes) : null,
        obrigatorio: dados.obrigatorio,
        ativo: true,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return mapearLinha(inserido);
  }

  async atualizar(
    id: number,
    dados: {
      rotulo?: string;
      tipo_campo?: TipoCampoPersonalizado;
      opcoes?: readonly string[] | null;
      obrigatorio?: boolean;
      ativo?: boolean;
    },
    tx: Transaction<BancoDados>,
  ): Promise<CampoPersonalizadoDto | null> {
    const atualizado = await tx
      .updateTable("campos_personalizados")
      .set({
        ...(dados.rotulo !== undefined ? { rotulo: dados.rotulo } : {}),
        ...(dados.tipo_campo !== undefined ? { tipo_campo: dados.tipo_campo } : {}),
        ...(dados.opcoes !== undefined
          ? { opcoes: dados.opcoes ? JSON.stringify(dados.opcoes) : null }
          : {}),
        ...(dados.obrigatorio !== undefined ? { obrigatorio: dados.obrigatorio } : {}),
        ...(dados.ativo !== undefined ? { ativo: dados.ativo } : {}),
        atualizado_em: sql`now()`,
      })
      .where("id", "=", id)
      .returningAll()
      .executeTakeFirst();
    return atualizado ? mapearLinha(atualizado) : null;
  }

  async listarValoresGravados(
    tipoRegistro: TipoRegistroCampo,
    chave: string,
    tx: Transaction<BancoDados>,
  ): Promise<unknown[]> {
    const tabela = TABELA_POR_TIPO_REGISTRO[tipoRegistro];
    const existeRes = await sql<{ existe: string | null }>`
      SELECT to_regclass(${`public.${tabela}`})::text AS existe
    `.execute(tx);

    if (!existeRes.rows[0]?.existe) {
      return [];
    }

    const res = await sql<{ valor: unknown }>`
      SELECT campos -> ${chave} AS valor
      FROM ${sql.table(`public.${tabela}`)}
      WHERE campos ? ${chave}
    `.execute(tx);
    return res.rows.map((r) => r.valor);
  }
}
