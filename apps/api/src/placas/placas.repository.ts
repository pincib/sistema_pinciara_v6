import { Inject, Injectable } from "@nestjs/common";
import type {
  AtualizarPlacaInput,
  ChaveMinimoPlacaInput,
  CriarPlacaInput,
  EstadoPlaca,
  FiltroPlacasInput,
  ItemMinimoPlacaInput,
  MaterialPlaca,
  MoverPlacaInput,
  PretensaoPlaca,
} from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { escaparLike } from "../shared-kernel/banco.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";
import { marcarComoDeletado } from "../shared-kernel/soft-delete.js";

export interface PlacaDto {
  id: number;
  codigo: string;
  altura_cm: number;
  comprimento_cm: number;
  material: MaterialPlaca;
  pretensao: PretensaoPlaca;
  estado: EstadoPlaca;
  imovel_id: number | null;
  data_instalacao: string | null;
  data_expiracao: string | null;
  data_remocao: string | null;
  responsavel_id: number | null;
  foto_anexo_id: number | null;
  observacoes: string | null;
  versao: number;
  criado_em: string;
  atualizado_em: string;
  deletado_em: string | null;
}

export interface PlacaMovimentoDto {
  id: string;
  placa_id: number;
  usuario_id: number | null;
  de_estado: string | null;
  para_estado: EstadoPlaca;
  de_imovel_id: number | null;
  para_imovel_id: number | null;
  observacao: string | null;
  criado_em: string;
}

export interface PlacaMinimoDto {
  material: MaterialPlaca;
  altura_cm: number;
  comprimento_cm: number;
  pretensao: PretensaoPlaca;
  quantidade_minima: number;
  atualizado_em: string;
}

type LinhaPlaca = {
  id: number;
  codigo: string;
  altura_cm: number;
  comprimento_cm: number;
  material: MaterialPlaca;
  pretensao: PretensaoPlaca;
  estado: EstadoPlaca;
  imovel_id: number | null;
  data_instalacao: string | null;
  data_expiracao: string | null;
  data_remocao: string | null;
  responsavel_id: number | null;
  foto_anexo_id: number | null;
  observacoes: string | null;
  versao: number;
  criado_em: Date;
  atualizado_em: Date;
  deletado_em: Date | null;
};

function mapearPlaca(l: LinhaPlaca): PlacaDto {
  return {
    id: l.id,
    codigo: l.codigo,
    altura_cm: l.altura_cm,
    comprimento_cm: l.comprimento_cm,
    material: l.material,
    pretensao: l.pretensao,
    estado: l.estado,
    imovel_id: l.imovel_id,
    data_instalacao: l.data_instalacao,
    data_expiracao: l.data_expiracao,
    data_remocao: l.data_remocao,
    responsavel_id: l.responsavel_id,
    foto_anexo_id: l.foto_anexo_id,
    observacoes: l.observacoes,
    versao: l.versao,
    criado_em: l.criado_em.toISOString(),
    atualizado_em: l.atualizado_em.toISOString(),
    deletado_em: l.deletado_em ? l.deletado_em.toISOString() : null,
  };
}

@Injectable()
export class PlacasRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível em PlacasRepository");
    }
    return this.db;
  }

  async listar(filtros: FiltroPlacasInput) {
    const db = this.exigirBanco();
    const aplicar = <T extends ReturnType<typeof db.selectFrom<"placas">>>(qb: T) => {
      let q = qb;
      q = (
        filtros.lixeira
          ? q.where("deletado_em", "is not", null)
          : q.where("deletado_em", "is", null)
      ) as T;
      if (filtros.estado) {
        q = q.where("estado", "=", filtros.estado) as T;
      }
      if (filtros.material) {
        q = q.where("material", "=", filtros.material) as T;
      }
      if (filtros.q) {
        const termo = `%${escaparLike(filtros.q.toLowerCase())}%`;
        q = q.where((eb) =>
          eb.or([
            eb(sql<boolean>`lower(codigo) LIKE ${termo} ESCAPE '\\'`, "=", true),
            eb(sql<boolean>`lower(coalesce(observacoes, '')) LIKE ${termo} ESCAPE '\\'`, "=", true),
          ]),
        ) as T;
      }
      return q;
    };

    const contagem = await aplicar(db.selectFrom("placas"))
      .select(sql<number>`count(*)::int`.as("total"))
      .executeTakeFirst();

    const offset = (filtros.pagina - 1) * filtros.limite;
    const rows = await aplicar(db.selectFrom("placas"))
      .selectAll()
      .orderBy("id", "desc")
      .limit(filtros.limite)
      .offset(offset)
      .execute();

    return {
      dados: rows.map(mapearPlaca),
      pagina: filtros.pagina,
      limite: filtros.limite,
      total: contagem?.total ?? 0,
    };
  }

  async listarAtivasQuadro(): Promise<PlacaDto[]> {
    const db = this.exigirBanco();
    const rows = await db
      .selectFrom("placas")
      .selectAll()
      .where("deletado_em", "is", null)
      .orderBy("id", "desc")
      .execute();
    return rows.map(mapearPlaca);
  }

  async buscarPorId(
    id: number,
    executor?: Kysely<BancoDados> | Transaction<BancoDados>,
    incluirDeletado = false,
  ): Promise<PlacaDto | null> {
    const db = executor ?? this.exigirBanco();
    let q = db.selectFrom("placas").selectAll().where("id", "=", id);
    if (!incluirDeletado) {
      q = q.where("deletado_em", "is", null);
    }
    const row = await q.executeTakeFirst();
    return row ? mapearPlaca(row) : null;
  }

  async imovelExiste(id: number, tx: Transaction<BancoDados>): Promise<boolean> {
    const row = await tx
      .selectFrom("imoveis")
      .select("id")
      .where("id", "=", id)
      .where("deletado_em", "is", null)
      .executeTakeFirst();
    return Boolean(row);
  }

  async registrarMovimento(
    dados: {
      placaId: number;
      usuarioId: number | null;
      deEstado: string | null;
      paraEstado: EstadoPlaca;
      deImovelId: number | null;
      paraImovelId: number | null;
      observacao?: string | null;
    },
    tx: Transaction<BancoDados>,
  ): Promise<void> {
    await tx
      .insertInto("placa_movimentos")
      .values({
        placa_id: dados.placaId,
        usuario_id: dados.usuarioId,
        de_estado: dados.deEstado,
        para_estado: dados.paraEstado,
        de_imovel_id: dados.deImovelId,
        para_imovel_id: dados.paraImovelId,
        observacao: dados.observacao ?? null,
      })
      .execute();
  }

  async inserir(
    dados: CriarPlacaInput & { codigo: string; criadoPor: number | null },
    tx: Transaction<BancoDados>,
  ): Promise<PlacaDto> {
    const imovelId = dados.estado_inicial === "utilizada" ? (dados.imovel_id ?? null) : null;
    const row = await tx
      .insertInto("placas")
      .values({
        codigo: dados.codigo,
        altura_cm: dados.altura_cm,
        comprimento_cm: dados.comprimento_cm,
        material: dados.material,
        pretensao: dados.pretensao,
        estado: dados.estado_inicial,
        imovel_id: imovelId,
        observacoes: dados.observacoes ?? null,
        criado_por: dados.criadoPor,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    await this.registrarMovimento(
      {
        placaId: row.id,
        usuarioId: dados.criadoPor,
        deEstado: null,
        paraEstado: dados.estado_inicial,
        deImovelId: null,
        paraImovelId: imovelId,
        observacao: "Cadastro inicial da placa",
      },
      tx,
    );

    return mapearPlaca(row);
  }

  async atualizarComVersao(
    id: number,
    dados: AtualizarPlacaInput,
    tx: Transaction<BancoDados>,
  ): Promise<PlacaDto | null> {
    const row = await tx
      .updateTable("placas")
      .set({
        ...(dados.altura_cm !== undefined ? { altura_cm: dados.altura_cm } : {}),
        ...(dados.comprimento_cm !== undefined ? { comprimento_cm: dados.comprimento_cm } : {}),
        ...(dados.material !== undefined ? { material: dados.material } : {}),
        ...(dados.pretensao !== undefined ? { pretensao: dados.pretensao } : {}),
        ...(dados.data_instalacao !== undefined ? { data_instalacao: dados.data_instalacao } : {}),
        ...(dados.data_expiracao !== undefined ? { data_expiracao: dados.data_expiracao } : {}),
        ...(dados.data_remocao !== undefined ? { data_remocao: dados.data_remocao } : {}),
        ...(dados.responsavel_id !== undefined ? { responsavel_id: dados.responsavel_id } : {}),
        ...(dados.foto_anexo_id !== undefined ? { foto_anexo_id: dados.foto_anexo_id } : {}),
        ...(dados.observacoes !== undefined ? { observacoes: dados.observacoes } : {}),
      })
      .where("id", "=", id)
      .where("versao", "=", dados.versao)
      .where("deletado_em", "is", null)
      .returningAll()
      .executeTakeFirst();

    return row ? mapearPlaca(row) : null;
  }

  async moverComVersao(
    atual: PlacaDto,
    dados: MoverPlacaInput,
    usuarioId: number | null,
    tx: Transaction<BancoDados>,
  ): Promise<PlacaDto | null> {
    const novoImovelId = dados.paraEstado === "utilizada" ? (dados.imovelId ?? null) : null;

    const row = await tx
      .updateTable("placas")
      .set({
        estado: dados.paraEstado,
        imovel_id: novoImovelId,
        ...(dados.data_instalacao !== undefined ? { data_instalacao: dados.data_instalacao } : {}),
        ...(dados.data_expiracao !== undefined ? { data_expiracao: dados.data_expiracao } : {}),
        ...(dados.data_remocao !== undefined ? { data_remocao: dados.data_remocao } : {}),
        ...(dados.responsavel_id !== undefined ? { responsavel_id: dados.responsavel_id } : {}),
      })
      .where("id", "=", atual.id)
      .where("versao", "=", dados.versao)
      .where("deletado_em", "is", null)
      .returningAll()
      .executeTakeFirst();

    if (!row) {
      return null;
    }

    await this.registrarMovimento(
      {
        placaId: atual.id,
        usuarioId,
        deEstado: atual.estado,
        paraEstado: dados.paraEstado,
        deImovelId: atual.imovel_id,
        paraImovelId: novoImovelId,
        observacao: dados.observacao ?? null,
      },
      tx,
    );

    return mapearPlaca(row);
  }

  async listarMovimentos(placaId: number): Promise<PlacaMovimentoDto[]> {
    const rows = await this.exigirBanco()
      .selectFrom("placa_movimentos")
      .selectAll()
      .where("placa_id", "=", placaId)
      .orderBy("id", "desc")
      .execute();

    return rows.map((r) => ({
      id: r.id.toString(),
      placa_id: r.placa_id,
      usuario_id: r.usuario_id,
      de_estado: r.de_estado,
      para_estado: r.para_estado,
      de_imovel_id: r.de_imovel_id,
      para_imovel_id: r.para_imovel_id,
      observacao: r.observacao,
      criado_em: r.criado_em.toISOString(),
    }));
  }

  private ehColunaAusente(erro: unknown): boolean {
    return (
      typeof erro === "object" &&
      erro !== null &&
      "code" in erro &&
      (erro as { code?: string }).code === "42703"
    );
  }

  async listarMinimos(
    executor?: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<PlacaMinimoDto[]> {
    const db = executor ?? this.exigirBanco();
    try {
      const rows = await db
        .selectFrom("placa_minimos")
        .selectAll()
        .orderBy("material", "asc")
        .orderBy("altura_cm", "asc")
        .orderBy("comprimento_cm", "asc")
        .orderBy("pretensao", "asc")
        .execute();
      return rows.map((r) => ({
        material: r.material,
        altura_cm: r.altura_cm,
        comprimento_cm: r.comprimento_cm,
        pretensao: r.pretensao ?? "ambos",
        quantidade_minima: r.quantidade_minima,
        atualizado_em: r.atualizado_em.toISOString(),
      }));
    } catch (erro) {
      if (!this.ehColunaAusente(erro)) {
        throw erro;
      }
      // shortcut: fallback temporário enquanto migração 0050 não roda em produção; remover após migração aplicada
      const rows = await db
        .selectFrom("placa_minimos")
        .select(["material", "altura_cm", "comprimento_cm", "quantidade_minima", "atualizado_em"])
        .orderBy("material", "asc")
        .orderBy("altura_cm", "asc")
        .orderBy("comprimento_cm", "asc")
        .execute();
      return rows.map((r) => ({
        material: r.material,
        altura_cm: r.altura_cm,
        comprimento_cm: r.comprimento_cm,
        pretensao: "ambos",
        quantidade_minima: r.quantidade_minima,
        atualizado_em: r.atualizado_em.toISOString(),
      }));
    }
  }

  async salvarMinimos(
    itens: readonly ItemMinimoPlacaInput[],
    tx: Transaction<BancoDados>,
  ): Promise<PlacaMinimoDto[]> {
    for (const item of itens) {
      await tx
        .insertInto("placa_minimos")
        .values({
          material: item.material,
          altura_cm: item.altura_cm,
          comprimento_cm: item.comprimento_cm,
          pretensao: item.pretensao,
          quantidade_minima: item.quantidade_minima,
        })
        .onConflict((oc) =>
          oc.columns(["material", "altura_cm", "comprimento_cm", "pretensao"]).doUpdateSet({
            quantidade_minima: item.quantidade_minima,
            atualizado_em: sql`now()`,
          }),
        )
        .execute();
    }
    return this.listarMinimos(tx);
  }

  async apagarMinimo(chave: ChaveMinimoPlacaInput, tx: Transaction<BancoDados>): Promise<boolean> {
    const r = await tx
      .deleteFrom("placa_minimos")
      .where("material", "=", chave.material)
      .where("altura_cm", "=", chave.altura_cm)
      .where("comprimento_cm", "=", chave.comprimento_cm)
      .where("pretensao", "=", chave.pretensao)
      .executeTakeFirst();
    return r.numDeletedRows > 0n;
  }

  async contarDisponiveisParaMinimo(
    material: MaterialPlaca,
    alturaCm: number,
    comprimentoCm: number,
    pretensao: PretensaoPlaca,
    tx: Transaction<BancoDados>,
  ): Promise<number> {
    const res = await tx
      .selectFrom("placas")
      .select(sql<number>`count(*)::int`.as("total"))
      .where("material", "=", material)
      .where("altura_cm", "=", alturaCm)
      .where("comprimento_cm", "=", comprimentoCm)
      .where("pretensao", "=", pretensao)
      .where("estado", "in", ["estoque", "a_fazer"])
      .where("deletado_em", "is", null)
      .executeTakeFirst();
    return res?.total ?? 0;
  }

  async desvincularParaLixeira(
    atual: PlacaDto,
    usuarioId: number | null,
    tx: Transaction<BancoDados>,
  ): Promise<void> {
    await tx
      .updateTable("placas")
      .set({
        estado: "estoque",
        imovel_id: null,
      })
      .where("id", "=", atual.id)
      .where("deletado_em", "is", null)
      .execute();

    await this.registrarMovimento(
      {
        placaId: atual.id,
        usuarioId,
        deEstado: atual.estado,
        paraEstado: "estoque",
        deImovelId: atual.imovel_id,
        paraImovelId: null,
        observacao: "Desvinculada ao mover placa para a lixeira",
      },
      tx,
    );
  }

  async moverParaLixeira(id: number, tx: Transaction<BancoDados>): Promise<boolean> {
    return marcarComoDeletado(tx, "placas", id);
  }
}
