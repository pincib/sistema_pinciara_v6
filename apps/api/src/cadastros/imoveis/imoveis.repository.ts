import { Inject, Injectable } from "@nestjs/common";
import type {
  AtualizarImovelInput,
  CotaProprietarioInput,
  CriarImovelInput,
  DetalhesImovelInput,
  FiltroImoveisInput,
  FinalidadeImovel,
  PretensaoImovel,
  TipoImovel,
} from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { escaparLike } from "../../shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";
import { marcarComoDeletado } from "../../shared-kernel/soft-delete.js";

export interface ImovelDetalhesDto {
  metragem_m2: string | null;
  salas: number | null;
  quartos: number | null;
  banheiros: number | null;
  lavabos: number | null;
  vagas_cobertas?: number;
  vagas_descobertas?: number;
  infraestrutura: Record<string, boolean>;
  servicos: Record<string, boolean>;
  lazer: Record<string, boolean>;
  social: Record<string, boolean>;
  intima: Record<string, boolean>;
  caracteristicas: Record<string, string>;
}

export interface ProprietarioCotaDto {
  pessoa_id: number;
  codigo: string;
  nome: string;
  cota_pb: number;
  ativo: boolean;
}

export interface ImovelDto {
  id: number;
  codigo: string;
  tipo_imovel: TipoImovel;
  edificio_id: number | null;
  logradouro: string;
  numero: string;
  complemento: string | null;
  bairro: string | null;
  cidade: string;
  estado: string;
  cep: string;
  pretensao: PretensaoImovel;
  finalidade: FinalidadeImovel;
  locado: boolean;
  local_chaves: string;
  iptu_inscricao: string | null;
  funesbom_inscricao: string | null;
  observacoes: string | null;
  descricao: string | null;
  condicoes_comerciais: string | null;
  pendente: boolean;
  ativo: boolean;
  inativado_em: string | null;
  campos: Record<string, unknown>;
  versao: number;
  criado_em: string;
  atualizado_em: string;
  deletado_em: string | null;
  detalhes: ImovelDetalhesDto;
  tipos_piso_ids: number[];
  codigos_anteriores: string[];
  proprietarios: ProprietarioCotaDto[];
}

function asBoolMap(val: unknown): Record<string, boolean> {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, boolean>)
    : {};
}

function asStringMap(val: unknown): Record<string, string> {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, string>)
    : {};
}

@Injectable()
export class ImoveisRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível em ImoveisRepository");
    }
    return this.db;
  }

  private async carregarImoveisPorIds(
    executor: Kysely<BancoDados> | Transaction<BancoDados>,
    ids: number[],
    opcoes: { incluirDeletado?: boolean; omitirVagasZero?: boolean } = {},
  ): Promise<ImovelDto[]> {
    if (ids.length === 0) {
      return [];
    }
    let q = executor.selectFrom("imoveis").selectAll().where("id", "in", ids);
    if (!opcoes.incluirDeletado) {
      q = q.where("deletado_em", "is", null);
    }
    const bases = await q.execute();
    if (bases.length === 0) {
      return [];
    }

    const [detRows, pisosRows, historicoRows, proprietariosRows] = await Promise.all([
      executor.selectFrom("imovel_detalhes").selectAll().where("imovel_id", "in", ids).execute(),
      executor
        .selectFrom("imovel_pisos")
        .select(["imovel_id", "tipo_piso_id"])
        .where("imovel_id", "in", ids)
        .orderBy("tipo_piso_id", "asc")
        .execute(),
      executor
        .selectFrom("imoveis_codigos_historico")
        .select(["imovel_id", "codigo"])
        .where("imovel_id", "in", ids)
        .orderBy("substituido_em", "desc")
        .execute(),
      executor
        .selectFrom("imovel_proprietarios as ip")
        .innerJoin("pessoas as p", "p.id", "ip.pessoa_id")
        .select(["ip.imovel_id", "ip.pessoa_id", "p.codigo", "p.nome", "ip.cota_pb", "ip.ativo"])
        .where("ip.imovel_id", "in", ids)
        .where("ip.ativo", "=", true)
        .orderBy("ip.cota_pb", "desc")
        .orderBy("ip.pessoa_id", "asc")
        .execute(),
    ]);

    const detPorImovel = new Map(detRows.map((d) => [d.imovel_id, d]));
    const pisosPorImovel = new Map<number, number[]>();
    for (const p of pisosRows) {
      const lista = pisosPorImovel.get(p.imovel_id) ?? [];
      lista.push(p.tipo_piso_id);
      pisosPorImovel.set(p.imovel_id, lista);
    }
    const histPorImovel = new Map<number, string[]>();
    for (const h of historicoRows) {
      const lista = histPorImovel.get(h.imovel_id) ?? [];
      lista.push(h.codigo);
      histPorImovel.set(h.imovel_id, lista);
    }
    const propPorImovel = new Map<
      number,
      Array<{ pessoa_id: number; codigo: string; nome: string; cota_pb: number; ativo: boolean }>
    >();
    for (const pr of proprietariosRows) {
      const lista = propPorImovel.get(pr.imovel_id) ?? [];
      lista.push({
        pessoa_id: pr.pessoa_id,
        codigo: pr.codigo,
        nome: pr.nome,
        cota_pb: pr.cota_pb,
        ativo: pr.ativo,
      });
      propPorImovel.set(pr.imovel_id, lista);
    }

    const omitirZeros = opcoes.omitirVagasZero === true;
    const dtoPorId = new Map<number, ImovelDto>();
    for (const base of bases) {
      const det = detPorImovel.get(base.id);
      const vagasCobertas = det?.vagas_cobertas ?? 0;
      const vagasDescobertas = det?.vagas_descobertas ?? 0;

      const detalhes: ImovelDetalhesDto = {
        metragem_m2: det?.metragem_m2 ?? null,
        salas: det?.salas ?? null,
        quartos: det?.quartos ?? null,
        banheiros: det?.banheiros ?? null,
        lavabos: det?.lavabos ?? null,
        ...(!omitirZeros || vagasCobertas > 0 ? { vagas_cobertas: vagasCobertas } : {}),
        ...(!omitirZeros || vagasDescobertas > 0 ? { vagas_descobertas: vagasDescobertas } : {}),
        infraestrutura: asBoolMap(det?.infraestrutura),
        servicos: asBoolMap(det?.servicos),
        lazer: asBoolMap(det?.lazer),
        social: asBoolMap(det?.social),
        intima: asBoolMap(det?.intima),
        caracteristicas: asStringMap(det?.caracteristicas),
      };

      dtoPorId.set(base.id, {
        id: base.id,
        codigo: base.codigo,
        tipo_imovel: base.tipo_imovel,
        edificio_id: base.edificio_id,
        logradouro: base.logradouro,
        numero: base.numero,
        complemento: base.complemento,
        bairro: base.bairro,
        cidade: base.cidade,
        estado: base.estado,
        cep: base.cep,
        pretensao: base.pretensao,
        finalidade: base.finalidade,
        locado: base.locado,
        local_chaves: base.local_chaves,
        iptu_inscricao: base.iptu_inscricao,
        funesbom_inscricao: base.funesbom_inscricao,
        observacoes: base.observacoes,
        descricao: base.descricao,
        condicoes_comerciais: base.condicoes_comerciais,
        pendente: base.pendente,
        ativo: base.ativo,
        inativado_em: base.inativado_em ? base.inativado_em.toISOString() : null,
        campos:
          base.campos && typeof base.campos === "object"
            ? (base.campos as Record<string, unknown>)
            : {},
        versao: base.versao,
        criado_em: base.criado_em.toISOString(),
        atualizado_em: base.atualizado_em.toISOString(),
        deletado_em: base.deletado_em ? base.deletado_em.toISOString() : null,
        detalhes,
        tipos_piso_ids: pisosPorImovel.get(base.id) ?? [],
        codigos_anteriores: histPorImovel.get(base.id) ?? [],
        proprietarios: propPorImovel.get(base.id) ?? [],
      });
    }

    return ids.map((id) => dtoPorId.get(id)).filter((d): d is ImovelDto => d !== undefined);
  }

  private async carregarImovel(
    executor: Kysely<BancoDados> | Transaction<BancoDados>,
    id: number,
    opcoes: { incluirDeletado?: boolean; omitirVagasZero?: boolean } = {},
  ): Promise<ImovelDto | null> {
    const lista = await this.carregarImoveisPorIds(executor, [id], opcoes);
    return lista[0] ?? null;
  }

  async buscarPorId(
    id: number,
    executor?: Kysely<BancoDados> | Transaction<BancoDados>,
    opcoes: { incluirDeletado?: boolean; omitirVagasZero?: boolean } = {},
  ): Promise<ImovelDto | null> {
    return this.carregarImovel(executor ?? this.exigirBanco(), id, opcoes);
  }

  async listar(filtros: FiltroImoveisInput) {
    const db = this.exigirBanco();
    const aplicar = <T extends ReturnType<typeof db.selectFrom<"imoveis">>>(qb: T) => {
      let q = qb;
      q = (
        filtros.lixeira
          ? q.where("deletado_em", "is not", null)
          : q.where("deletado_em", "is", null)
      ) as T;
      if (filtros.tipo) {
        q = q.where("tipo_imovel", "=", filtros.tipo) as T;
      }
      if (filtros.cidade) {
        const c = `%${escaparLike(filtros.cidade.toLowerCase())}%`;
        q = q.where(sql<boolean>`lower(cidade) LIKE ${c} ESCAPE '\\'`, "=", true) as T;
      }
      if (filtros.pretensao) {
        q = q.where("pretensao", "=", filtros.pretensao) as T;
      }
      if (filtros.locado !== undefined) {
        q = q.where("locado", "=", filtros.locado) as T;
      }
      if (filtros.pendente !== undefined) {
        q = q.where("pendente", "=", filtros.pendente) as T;
      }
      if (filtros.q) {
        const termo = `%${escaparLike(filtros.q.toLowerCase())}%`;
        q = q.where((eb) =>
          eb.or([
            eb(sql<boolean>`lower(codigo) LIKE ${termo} ESCAPE '\\'`, "=", true),
            eb(sql<boolean>`lower(logradouro) LIKE ${termo} ESCAPE '\\'`, "=", true),
            eb(sql<boolean>`lower(coalesce(bairro, '')) LIKE ${termo} ESCAPE '\\'`, "=", true),
            eb(sql<boolean>`lower(cidade) LIKE ${termo} ESCAPE '\\'`, "=", true),
            eb(
              sql<boolean>`EXISTS (SELECT 1 FROM public.imoveis_codigos_historico h WHERE h.imovel_id = imoveis.id AND lower(h.codigo) LIKE ${termo} ESCAPE '\\')`,
              "=",
              true,
            ),
          ]),
        ) as T;
      }
      return q;
    };

    const contagem = await aplicar(db.selectFrom("imoveis"))
      .select(sql<number>`count(*)::int`.as("total"))
      .executeTakeFirst();

    const offset = (filtros.pagina - 1) * filtros.limite;
    const ids = await aplicar(db.selectFrom("imoveis"))
      .select("id")
      .orderBy("id", "desc")
      .limit(filtros.limite)
      .offset(offset)
      .execute();

    const dados = await this.carregarImoveisPorIds(
      db,
      ids.map((item) => item.id),
      {
        incluirDeletado: filtros.lixeira,
        omitirVagasZero: false,
      },
    );

    return {
      dados,
      pagina: filtros.pagina,
      limite: filtros.limite,
      total: contagem?.total ?? 0,
    };
  }

  async edificioExiste(id: number, tx: Transaction<BancoDados>): Promise<boolean> {
    const row = await tx
      .selectFrom("edificios")
      .select("id")
      .where("id", "=", id)
      .where("deletado_em", "is", null)
      .executeTakeFirst();
    return Boolean(row);
  }

  async contarTiposPisoValidos(
    ids: readonly number[],
    tx: Transaction<BancoDados>,
  ): Promise<number> {
    if (ids.length === 0) {
      return 0;
    }
    const unicos = [...new Set(ids)];
    const res = await tx
      .selectFrom("listas_sistema")
      .select(sql<number>`count(*)::int`.as("total"))
      .where("lista", "=", "tipos_piso")
      .where("id", "in", unicos)
      .executeTakeFirst();
    return res?.total ?? 0;
  }

  async gravarDetalhesEPisos(
    imovelId: number,
    detalhes: DetalhesImovelInput | undefined,
    pisosIds: readonly number[] | undefined,
    tx: Transaction<BancoDados>,
  ): Promise<void> {
    if (detalhes !== undefined) {
      const metragemStr =
        detalhes.metragem_m2 !== undefined && detalhes.metragem_m2 !== null
          ? String(detalhes.metragem_m2)
          : null;
      await tx
        .insertInto("imovel_detalhes")
        .values({
          imovel_id: imovelId,
          metragem_m2: metragemStr,
          salas: detalhes.salas ?? null,
          quartos: detalhes.quartos ?? null,
          banheiros: detalhes.banheiros ?? null,
          lavabos: detalhes.lavabos ?? null,
          vagas_cobertas: detalhes.vagas_cobertas,
          vagas_descobertas: detalhes.vagas_descobertas,
          infraestrutura: JSON.stringify(detalhes.infraestrutura),
          servicos: JSON.stringify(detalhes.servicos),
          lazer: JSON.stringify(detalhes.lazer),
          social: JSON.stringify(detalhes.social),
          intima: JSON.stringify(detalhes.intima),
          caracteristicas: JSON.stringify(detalhes.caracteristicas ?? {}),
        })
        .onConflict((oc) =>
          oc.column("imovel_id").doUpdateSet({
            metragem_m2: metragemStr,
            salas: detalhes.salas ?? null,
            quartos: detalhes.quartos ?? null,
            banheiros: detalhes.banheiros ?? null,
            lavabos: detalhes.lavabos ?? null,
            vagas_cobertas: detalhes.vagas_cobertas,
            vagas_descobertas: detalhes.vagas_descobertas,
            infraestrutura: JSON.stringify(detalhes.infraestrutura),
            servicos: JSON.stringify(detalhes.servicos),
            lazer: JSON.stringify(detalhes.lazer),
            social: JSON.stringify(detalhes.social),
            intima: JSON.stringify(detalhes.intima),
            caracteristicas: JSON.stringify(detalhes.caracteristicas ?? {}),
          }),
        )
        .execute();
    }

    if (pisosIds !== undefined) {
      await tx.deleteFrom("imovel_pisos").where("imovel_id", "=", imovelId).execute();
      for (const tipoPisoId of new Set(pisosIds)) {
        await tx
          .insertInto("imovel_pisos")
          .values({ imovel_id: imovelId, tipo_piso_id: tipoPisoId })
          .execute();
      }
    }
  }

  async inserir(
    dados: CriarImovelInput & {
      codigo: string;
      criadoPor: number | null;
      proprietariosResolvidos: CotaProprietarioInput[];
    },
    camposValidados: Record<string, unknown>,
    tx: Transaction<BancoDados>,
  ): Promise<ImovelDto> {
    const row = await tx
      .insertInto("imoveis")
      .values({
        codigo: dados.codigo,
        tipo_imovel: dados.tipo_imovel,
        edificio_id: dados.edificio_id ?? null,
        logradouro: dados.logradouro.trim(),
        numero: dados.numero.trim(),
        complemento: dados.complemento ?? null,
        bairro: dados.bairro ?? null,
        cidade: dados.cidade.trim(),
        estado: dados.estado,
        cep: dados.cep,
        pretensao: dados.pretensao,
        finalidade: dados.finalidade,
        locado: dados.locado,
        local_chaves: dados.local_chaves.trim(),
        iptu_inscricao: dados.iptu_inscricao ?? null,
        funesbom_inscricao: dados.funesbom_inscricao ?? null,
        observacoes: dados.observacoes ?? null,
        descricao: dados.descricao ?? null,
        condicoes_comerciais: dados.condicoes_comerciais ?? null,
        pendente: dados.pendente,
        campos: JSON.stringify(camposValidados),
        criado_por: dados.criadoPor,
      })
      .returning("id")
      .executeTakeFirstOrThrow();

    await this.gravarDetalhesEPisos(
      row.id,
      dados.detalhes ?? {
        vagas_cobertas: 0,
        vagas_descobertas: 0,
        infraestrutura: {},
        servicos: {},
        lazer: {},
        social: {},
        intima: {},
        caracteristicas: {},
      },
      dados.tipos_piso_ids,
      tx,
    );

    for (const prop of dados.proprietariosResolvidos) {
      await tx
        .insertInto("imovel_proprietarios")
        .values({
          imovel_id: row.id,
          pessoa_id: prop.pessoa_id,
          cota_pb: prop.cota_pb,
          ativo: true,
        })
        .execute();
    }

    const dto = await this.carregarImovel(tx, row.id, { omitirVagasZero: false });
    if (!dto) {
      throw new Error("Falha ao recarregar imóvel criado");
    }
    return dto;
  }

  async travarImovelParaCotas(imovelId: number, tx: Transaction<BancoDados>): Promise<boolean> {
    const res = await sql<{ id: number }>`
      SELECT id FROM public.imoveis WHERE id = ${imovelId} AND deletado_em IS NULL FOR UPDATE
    `.execute(tx);
    return res.rows.length > 0;
  }

  async verificarProprietarioValido(
    pessoaId: number,
    tx: Transaction<BancoDados>,
  ): Promise<boolean> {
    const row = await tx
      .selectFrom("pessoas as p")
      .innerJoin("pessoa_papeis as pp", "pp.pessoa_id", "p.id")
      .select("p.id")
      .where("p.id", "=", pessoaId)
      .where("p.deletado_em", "is", null)
      .where("pp.papel", "=", "proprietario")
      .executeTakeFirst();
    return Boolean(row);
  }

  async substituirProprietarios(
    imovelId: number,
    cotas: readonly CotaProprietarioInput[],
    tx: Transaction<BancoDados>,
  ): Promise<ImovelDto | null> {
    const ids = cotas.map((c) => c.pessoa_id);
    await tx
      .deleteFrom("imovel_proprietarios")
      .where("imovel_id", "=", imovelId)
      .where("pessoa_id", "not in", ids)
      .execute();

    for (const item of cotas) {
      await tx
        .insertInto("imovel_proprietarios")
        .values({
          imovel_id: imovelId,
          pessoa_id: item.pessoa_id,
          cota_pb: item.cota_pb,
          ativo: true,
        })
        .onConflict((oc) =>
          oc.columns(["imovel_id", "pessoa_id"]).doUpdateSet({
            cota_pb: item.cota_pb,
            ativo: true,
            atualizado_em: sql`now()`,
          }),
        )
        .execute();
    }

    return this.carregarImovel(tx, imovelId, { omitirVagasZero: false });
  }

  async atualizarComVersao(
    id: number,
    dados: AtualizarImovelInput,
    extras: {
      novoCodigo?: string;
      codigoAnterior?: string;
      campos?: Record<string, unknown>;
    },
    tx: Transaction<BancoDados>,
  ): Promise<ImovelDto | null> {
    if (extras.codigoAnterior) {
      await tx
        .insertInto("imoveis_codigos_historico")
        .values({
          codigo: extras.codigoAnterior,
          imovel_id: id,
        })
        .execute();
    }

    const row = await tx
      .updateTable("imoveis")
      .set({
        ...(extras.novoCodigo ? { codigo: extras.novoCodigo } : {}),
        ...(dados.tipo_imovel !== undefined ? { tipo_imovel: dados.tipo_imovel } : {}),
        ...(dados.edificio_id !== undefined ? { edificio_id: dados.edificio_id } : {}),
        ...(dados.logradouro !== undefined ? { logradouro: dados.logradouro.trim() } : {}),
        ...(dados.numero !== undefined ? { numero: dados.numero.trim() } : {}),
        ...(dados.complemento !== undefined ? { complemento: dados.complemento } : {}),
        ...(dados.bairro !== undefined ? { bairro: dados.bairro } : {}),
        ...(dados.cidade !== undefined ? { cidade: dados.cidade.trim() } : {}),
        ...(dados.estado !== undefined ? { estado: dados.estado } : {}),
        ...(dados.cep !== undefined ? { cep: dados.cep } : {}),
        ...(dados.pretensao !== undefined ? { pretensao: dados.pretensao } : {}),
        ...(dados.finalidade !== undefined ? { finalidade: dados.finalidade } : {}),
        ...(dados.locado !== undefined ? { locado: dados.locado } : {}),
        ...(dados.local_chaves !== undefined ? { local_chaves: dados.local_chaves.trim() } : {}),
        ...(dados.iptu_inscricao !== undefined ? { iptu_inscricao: dados.iptu_inscricao } : {}),
        ...(dados.funesbom_inscricao !== undefined
          ? { funesbom_inscricao: dados.funesbom_inscricao }
          : {}),
        ...(dados.observacoes !== undefined ? { observacoes: dados.observacoes } : {}),
        ...(dados.descricao !== undefined ? { descricao: dados.descricao } : {}),
        ...(dados.condicoes_comerciais !== undefined
          ? { condicoes_comerciais: dados.condicoes_comerciais }
          : {}),
        ...(extras.campos !== undefined ? { campos: JSON.stringify(extras.campos) } : {}),
      })
      .where("id", "=", id)
      .where("versao", "=", dados.versao)
      .where("deletado_em", "is", null)
      .returning("id")
      .executeTakeFirst();

    if (!row) {
      return null;
    }

    await this.gravarDetalhesEPisos(id, dados.detalhes, dados.tipos_piso_ids, tx);
    return this.carregarImovel(tx, id, { omitirVagasZero: false });
  }

  async listarHistoricoCodigo(imovelId: number) {
    const db = this.exigirBanco();
    const rows = await db
      .selectFrom("imoveis_codigos_historico")
      .selectAll()
      .where("imovel_id", "=", imovelId)
      .orderBy("substituido_em", "desc")
      .execute();
    return rows.map((r) => ({
      codigo: r.codigo,
      imovel_id: r.imovel_id,
      substituido_em: r.substituido_em.toISOString(),
    }));
  }

  async listarPlacasDoImovel(imovelId: number) {
    const db = this.exigirBanco();
    const rows = await db
      .selectFrom("placas")
      .select([
        "id",
        "codigo",
        "altura_cm",
        "comprimento_cm",
        "material",
        "pretensao",
        "estado",
        "imovel_id",
        "data_instalacao",
        "data_expiracao",
        "data_remocao",
        "versao",
      ])
      .where("imovel_id", "=", imovelId)
      .where("estado", "=", "utilizada")
      .where("deletado_em", "is", null)
      .orderBy("id", "desc")
      .execute();
    return rows;
  }

  async listarDependencias(imovelId: number, tx: Transaction<BancoDados>): Promise<string[]> {
    const inquilinos = await tx
      .selectFrom("pessoa_inquilino")
      .select(sql<number>`count(*)::int`.as("total"))
      .where("imovel_referencia_id", "=", imovelId)
      .executeTakeFirst();
    const deps: string[] = [];
    if ((inquilinos?.total ?? 0) > 0) {
      deps.push("Inquilino usando este imóvel como referência");
    }

    const checagens: Array<{ tabela: string; coluna: string; descricao: string; extra?: string }> =
      [
        { tabela: "contratos", coluna: "imovel_id", descricao: "Contrato vinculado" },
        {
          tabela: "placas",
          coluna: "imovel_id",
          descricao: "Placa utilizada no imóvel",
          extra: "AND estado = 'utilizada'",
        },
        { tabela: "despesas", coluna: "imovel_id", descricao: "Despesa vinculada" },
        { tabela: "tributos_imovel", coluna: "imovel_id", descricao: "Tributo vinculado" },
      ];
    for (const c of checagens) {
      const exists = await sql<{ reg: string | null }>`
        SELECT to_regclass(${`public.${c.tabela}`})::text AS reg
      `.execute(tx);
      if (!exists.rows[0]?.reg) {
        continue;
      }
      const res = await sql<{ total: number }>`
        SELECT count(*)::int AS total
        FROM ${sql.table(`public.${c.tabela}`)}
        WHERE ${sql.ref(c.coluna)} = ${imovelId} ${sql.raw(c.extra ?? "")}
      `.execute(tx);
      if ((res.rows[0]?.total ?? 0) > 0) {
        deps.push(c.descricao);
      }
    }
    return deps;
  }

  async moverParaLixeira(imovelId: number, tx: Transaction<BancoDados>): Promise<boolean> {
    return marcarComoDeletado(tx, "imoveis", imovelId);
  }

  async listarPendentes(conn?: Kysely<BancoDados> | Transaction<BancoDados>) {
    const c = conn ?? this.exigirBanco();
    return c
      .selectFrom("imoveis")
      .select([
        "id",
        "codigo",
        "tipo_imovel",
        "logradouro",
        "numero",
        "cidade",
        "local_chaves",
        "versao",
        "criado_em",
      ])
      .where("deletado_em", "is", null)
      .where("pendente", "=", true)
      .orderBy("id", "desc")
      .execute();
  }

  async contarElegiveisIndicadores(
    conn?: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<number> {
    const c = conn ?? this.exigirBanco();
    const res = await c
      .selectFrom("imoveis")
      .select(sql<number>`count(*)::int`.as("total"))
      .where("deletado_em", "is", null)
      .where("pendente", "=", false)
      .executeTakeFirst();
    return res?.total ?? 0;
  }

  async concluirImovel(
    id: number,
    versaoAtual: number,
    tx: Transaction<BancoDados>,
  ): Promise<ImovelDto | null> {
    const res = await tx
      .updateTable("imoveis")
      .set({
        pendente: false,
        versao: versaoAtual + 1,
        atualizado_em: new Date(),
      })
      .where("id", "=", id)
      .where("versao", "=", versaoAtual)
      .where("deletado_em", "is", null)
      .returning("id")
      .executeTakeFirst();
    if (!res) {
      return null;
    }
    return this.carregarImovel(tx, id, { omitirVagasZero: false });
  }
}
