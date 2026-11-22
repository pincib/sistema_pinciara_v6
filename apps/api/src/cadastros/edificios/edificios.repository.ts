import { Inject, Injectable } from "@nestjs/common";
import type {
  AtualizarEdificioInput,
  CriarEdificioInput,
  FiltroEdificiosInput,
} from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { escaparLike } from "../../shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";
import { marcarComoDeletado } from "../../shared-kernel/soft-delete.js";

export interface EdificioDto {
  id: number;
  codigo: string;
  nome: string;
  endereco: string;
  administradora: string | null;
  observacoes: string | null;
  versao: number;
  criado_em: string;
  atualizado_em: string;
  deletado_em: string | null;
}

type LinhaEdificio = {
  id: number;
  codigo: string;
  nome: string;
  endereco: string;
  administradora: string | null;
  observacoes: string | null;
  versao: number;
  criado_em: Date;
  atualizado_em: Date;
  deletado_em: Date | null;
};

function mapearEdificio(l: LinhaEdificio): EdificioDto {
  return {
    id: l.id,
    codigo: l.codigo,
    nome: l.nome,
    endereco: l.endereco,
    administradora: l.administradora,
    observacoes: l.observacoes,
    versao: l.versao,
    criado_em: l.criado_em.toISOString(),
    atualizado_em: l.atualizado_em.toISOString(),
    deletado_em: l.deletado_em ? l.deletado_em.toISOString() : null,
  };
}

@Injectable()
export class EdificiosRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível em EdificiosRepository");
    }
    return this.db;
  }

  async listar(filtros: FiltroEdificiosInput) {
    const db = this.exigirBanco();
    const aplicar = <T extends ReturnType<typeof db.selectFrom<"edificios">>>(qb: T) => {
      let q = qb;
      q = (
        filtros.lixeira
          ? q.where("deletado_em", "is not", null)
          : q.where("deletado_em", "is", null)
      ) as T;
      if (filtros.q) {
        const termo = `%${escaparLike(filtros.q.toLowerCase())}%`;
        q = q.where((eb) =>
          eb.or([
            eb(sql<boolean>`lower(nome) LIKE ${termo} ESCAPE '\\'`, "=", true),
            eb(sql<boolean>`lower(codigo) LIKE ${termo} ESCAPE '\\'`, "=", true),
            eb(sql<boolean>`lower(endereco) LIKE ${termo} ESCAPE '\\'`, "=", true),
          ]),
        ) as T;
      }
      return q;
    };

    const contagem = await aplicar(db.selectFrom("edificios"))
      .select(sql<number>`count(*)::int`.as("total"))
      .executeTakeFirst();

    const offset = (filtros.pagina - 1) * filtros.limite;
    const linhas = await aplicar(db.selectFrom("edificios"))
      .selectAll()
      .orderBy("id", "desc")
      .limit(filtros.limite)
      .offset(offset)
      .execute();

    return {
      dados: linhas.map(mapearEdificio),
      pagina: filtros.pagina,
      limite: filtros.limite,
      total: contagem?.total ?? 0,
    };
  }

  async buscarPorId(
    id: number,
    executor?: Kysely<BancoDados> | Transaction<BancoDados>,
    incluirDeletado = false,
  ): Promise<EdificioDto | null> {
    const db = executor ?? this.exigirBanco();
    let q = db.selectFrom("edificios").selectAll().where("id", "=", id);
    if (!incluirDeletado) {
      q = q.where("deletado_em", "is", null);
    }
    const row = await q.executeTakeFirst();
    return row ? mapearEdificio(row) : null;
  }

  async inserir(
    dados: CriarEdificioInput & { codigo: string; criadoPor: number | null },
    tx: Transaction<BancoDados>,
  ): Promise<EdificioDto> {
    const row = await tx
      .insertInto("edificios")
      .values({
        codigo: dados.codigo,
        nome: dados.nome.trim(),
        endereco: dados.endereco.trim(),
        administradora: dados.administradora ?? null,
        observacoes: dados.observacoes ?? null,
        criado_por: dados.criadoPor,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return mapearEdificio(row);
  }

  async atualizarComVersao(
    id: number,
    dados: AtualizarEdificioInput,
    tx: Transaction<BancoDados>,
  ): Promise<EdificioDto | null> {
    const row = await tx
      .updateTable("edificios")
      .set({
        ...(dados.nome !== undefined ? { nome: dados.nome.trim() } : {}),
        ...(dados.endereco !== undefined ? { endereco: dados.endereco.trim() } : {}),
        ...(dados.administradora !== undefined ? { administradora: dados.administradora } : {}),
        ...(dados.observacoes !== undefined ? { observacoes: dados.observacoes } : {}),
      })
      .where("id", "=", id)
      .where("versao", "=", dados.versao)
      .where("deletado_em", "is", null)
      .returningAll()
      .executeTakeFirst();
    return row ? mapearEdificio(row) : null;
  }

  async contarImoveisVinculados(id: number, tx: Transaction<BancoDados>): Promise<number> {
    const res = await tx
      .selectFrom("imoveis")
      .select(sql<number>`count(*)::int`.as("total"))
      .where("edificio_id", "=", id)
      .executeTakeFirst();
    return res?.total ?? 0;
  }

  async moverParaLixeira(id: number, tx: Transaction<BancoDados>): Promise<boolean> {
    return marcarComoDeletado(tx, "edificios", id);
  }
}
