import { Inject, Injectable } from "@nestjs/common";
import type {
  AtualizarContratoInput,
  CotaInquilinoInput,
  CriarContratoInput,
  FiltroContratosInput,
  IndiceReajuste,
  StatusContrato,
  TipoLocacao,
} from "@pinciara/shared";
import { type Kysely, type Selectable, sql, type Transaction } from "kysely";
import type { BancoDados, ContratosTabela } from "../../db/types.js";
import { escaparLike } from "../shared-kernel/banco.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";
import { marcarComoDeletado } from "../shared-kernel/soft-delete.js";

export interface InquilinoCotaDto {
  pessoa_id: number;
  codigo: string;
  nome: string;
  cota_pb: number;
  ativo: boolean;
}

export interface ContratoDto {
  id: number;
  codigo: string;
  imovel_id: number;
  imovel_codigo: string;
  imovel_endereco: string;
  fiador_id: number | null;
  status: StatusContrato;
  tipo_locacao: TipoLocacao;
  inicio: string;
  fim: string;
  data_base: string;
  dia_vencimento: number;
  aluguel_centavos: string;
  taxa_adm_pb: number;
  indice_reajuste: IndiceReajuste;
  multa_rescisao_meses: number;
  multa_rescisao_centavos: string | null;
  observacoes: string | null;
  campos: Record<string, unknown>;
  ativado_em: string | null;
  encerrado_em: string | null;
  versao: number;
  criado_em: string;
  atualizado_em: string;
  deletado_em: string | null;
  inquilinos: InquilinoCotaDto[];
}

function asCamposJson(val: unknown): Record<string, unknown> {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

@Injectable()
export class ContratosRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível");
    }
    return this.db;
  }

  private async carregarContratosPorIds(
    conn: Kysely<BancoDados> | Transaction<BancoDados>,
    ids: number[],
    incluirDeletado = false,
  ): Promise<ContratoDto[]> {
    if (ids.length === 0) {
      return [];
    }
    let q = conn.selectFrom("contratos").selectAll().where("id", "in", ids);
    if (!incluirDeletado) {
      q = q.where("deletado_em", "is", null);
    }
    const bases: Selectable<ContratosTabela>[] = await q.execute();
    if (bases.length === 0) {
      return [];
    }

    const imovelIds = [...new Set(bases.map((b) => b.imovel_id))];
    const [imoveisRows, inqsRows] = await Promise.all([
      conn
        .selectFrom("imoveis")
        .select(["id", "codigo", "logradouro", "numero"])
        .where("id", "in", imovelIds)
        .execute(),
      conn
        .selectFrom("contrato_inquilinos as ci")
        .innerJoin("pessoas as p", "p.id", "ci.pessoa_id")
        .select(["ci.contrato_id", "ci.pessoa_id", "p.codigo", "p.nome", "ci.cota_pb", "ci.ativo"])
        .where("ci.contrato_id", "in", ids)
        .orderBy("ci.cota_pb", "desc")
        .orderBy("ci.pessoa_id", "asc")
        .execute(),
    ]);

    const imovelPorId = new Map(imoveisRows.map((im) => [im.id, im]));
    const inqsPorContrato = new Map<
      number,
      Array<{ pessoa_id: number; codigo: string; nome: string; cota_pb: number; ativo: boolean }>
    >();
    for (const inq of inqsRows) {
      const lista = inqsPorContrato.get(inq.contrato_id) ?? [];
      lista.push({
        pessoa_id: inq.pessoa_id,
        codigo: inq.codigo,
        nome: inq.nome,
        cota_pb: inq.cota_pb,
        ativo: inq.ativo,
      });
      inqsPorContrato.set(inq.contrato_id, lista);
    }

    const dtoPorId = new Map<number, ContratoDto>();
    for (const base of bases) {
      const imovel = imovelPorId.get(base.imovel_id);
      dtoPorId.set(base.id, {
        id: base.id,
        codigo: base.codigo,
        imovel_id: base.imovel_id,
        imovel_codigo: imovel?.codigo ?? "",
        imovel_endereco: imovel ? `${imovel.logradouro}, ${imovel.numero}` : "",
        fiador_id: base.fiador_id,
        status: base.status,
        tipo_locacao: base.tipo_locacao,
        inicio: base.inicio,
        fim: base.fim,
        data_base: base.data_base,
        dia_vencimento: base.dia_vencimento,
        aluguel_centavos: base.aluguel_centavos.toString(),
        taxa_adm_pb: base.taxa_adm_pb,
        indice_reajuste: base.indice_reajuste,
        multa_rescisao_meses: base.multa_rescisao_meses,
        multa_rescisao_centavos:
          base.multa_rescisao_centavos !== null ? base.multa_rescisao_centavos.toString() : null,
        observacoes: base.observacoes,
        campos: asCamposJson(base.campos),
        ativado_em: base.ativado_em ? base.ativado_em.toISOString() : null,
        encerrado_em: base.encerrado_em ? base.encerrado_em.toISOString() : null,
        versao: base.versao,
        criado_em: base.criado_em.toISOString(),
        atualizado_em: base.atualizado_em.toISOString(),
        deletado_em: base.deletado_em ? base.deletado_em.toISOString() : null,
        inquilinos: inqsPorContrato.get(base.id) ?? [],
      });
    }

    return ids.map((id) => dtoPorId.get(id)).filter((d): d is ContratoDto => d !== undefined);
  }

  private async carregarContrato(
    conn: Kysely<BancoDados> | Transaction<BancoDados>,
    id: number,
    incluirDeletado = false,
  ): Promise<ContratoDto | null> {
    const lista = await this.carregarContratosPorIds(conn, [id], incluirDeletado);
    return lista[0] ?? null;
  }

  async buscarPorId(
    id: number,
    conn?: Kysely<BancoDados> | Transaction<BancoDados>,
    opcoes: { incluirDeletado?: boolean; travar?: boolean } = {},
  ): Promise<ContratoDto | null> {
    const c = conn ?? this.exigirBanco();
    if (opcoes.travar) {
      await c
        .selectFrom("contratos")
        .select("id")
        .where("id", "=", id)
        .forUpdate()
        .executeTakeFirst();
    }
    return this.carregarContrato(c, id, opcoes.incluirDeletado ?? false);
  }

  async listar(filtros: FiltroContratosInput) {
    const db = this.exigirBanco();

    const aplicar = <T extends ReturnType<typeof db.selectFrom<"contratos">>>(query: T): T => {
      let q = query;
      q = filtros.lixeira
        ? (q.where("deletado_em", "is not", null) as T)
        : (q.where("deletado_em", "is", null) as T);
      if (filtros.status) {
        q = q.where("status", "=", filtros.status) as T;
      }
      if (filtros.imovel_id !== undefined) {
        q = q.where("imovel_id", "=", filtros.imovel_id) as T;
      }
      if (filtros.inquilino_id !== undefined) {
        const inqId = filtros.inquilino_id;
        q = q.where(
          sql<boolean>`EXISTS (SELECT 1 FROM public.contrato_inquilinos ci WHERE ci.contrato_id = contratos.id AND ci.pessoa_id = ${inqId} AND ci.ativo = true)`,
          "=",
          true,
        ) as T;
      }
      if (filtros.q) {
        const padrao = `%${escaparLike(filtros.q.toLowerCase())}%`;
        q = q.where((eb) =>
          eb.or([
            eb(sql<boolean>`lower(codigo) LIKE ${padrao} ESCAPE '\\'`, "=", true),
            eb(
              sql<boolean>`EXISTS (SELECT 1 FROM public.imoveis im WHERE im.id = contratos.imovel_id AND (lower(im.codigo) LIKE ${padrao} ESCAPE '\\' OR lower(im.logradouro) LIKE ${padrao} ESCAPE '\\'))`,
              "=",
              true,
            ),
            eb(
              sql<boolean>`EXISTS (SELECT 1 FROM public.contrato_inquilinos ci JOIN public.pessoas p ON p.id = ci.pessoa_id WHERE ci.contrato_id = contratos.id AND ci.ativo = true AND lower(p.nome) LIKE ${padrao} ESCAPE '\\')`,
              "=",
              true,
            ),
          ]),
        ) as T;
      }
      return q;
    };

    const contagem = await aplicar(db.selectFrom("contratos"))
      .select(sql<number>`count(*)::int`.as("total"))
      .executeTakeFirst();

    const offset = (filtros.pagina - 1) * filtros.limite;
    const ids = await aplicar(db.selectFrom("contratos"))
      .select("id")
      .orderBy("id", "desc")
      .limit(filtros.limite)
      .offset(offset)
      .execute();

    const dados = await this.carregarContratosPorIds(
      db,
      ids.map((r) => r.id),
      filtros.lixeira,
    );

    return {
      dados,
      pagina: filtros.pagina,
      limite: filtros.limite,
      total: contagem?.total ?? 0,
    };
  }

  async buscarImovelParaContrato(
    imovelId: number,
    tx: Transaction<BancoDados>,
  ): Promise<{ id: number; pendente: boolean } | null> {
    return (
      (await tx
        .selectFrom("imoveis")
        .select(["id", "pendente"])
        .where("id", "=", imovelId)
        .where("deletado_em", "is", null)
        .executeTakeFirst()) ?? null
    );
  }

  async buscarInquilinoElegivel(
    pessoaId: number,
    tx: Transaction<BancoDados>,
  ): Promise<{ encontrado: boolean; pendente: boolean; temPapelInquilino: boolean }> {
    const pessoa = await tx
      .selectFrom("pessoas")
      .select(["id", "pendente"])
      .where("id", "=", pessoaId)
      .where("deletado_em", "is", null)
      .executeTakeFirst();
    if (!pessoa) {
      return { encontrado: false, pendente: false, temPapelInquilino: false };
    }
    const papel = await tx
      .selectFrom("pessoa_papeis")
      .select("papel")
      .where("pessoa_id", "=", pessoaId)
      .where("papel", "=", "inquilino")
      .executeTakeFirst();
    return {
      encontrado: true,
      pendente: pessoa.pendente,
      temPapelInquilino: Boolean(papel),
    };
  }

  async inserir(
    dados: CriarContratoInput & { codigo: string; criadoPor: number | null },
    camposValidados: Record<string, unknown>,
    tx: Transaction<BancoDados>,
  ): Promise<ContratoDto> {
    const row = await tx
      .insertInto("contratos")
      .values({
        codigo: dados.codigo,
        imovel_id: dados.imovel_id,
        fiador_id: null,
        status: "pendente",
        tipo_locacao: dados.tipo_locacao,
        inicio: dados.inicio,
        fim: dados.fim,
        data_base: dados.data_base ?? dados.inicio,
        dia_vencimento: dados.dia_vencimento,
        aluguel_centavos: dados.aluguel_centavos,
        taxa_adm_pb: dados.taxa_adm_pb,
        indice_reajuste: dados.indice_reajuste,
        multa_rescisao_meses: dados.multa_rescisao_meses,
        multa_rescisao_centavos: dados.multa_rescisao_centavos ?? null,
        observacoes: dados.observacoes ?? null,
        campos: JSON.stringify(camposValidados),
        ativado_em: null,
        encerrado_em: null,
        criado_por: dados.criadoPor,
        deletado_em: null,
      })
      .returning("id")
      .executeTakeFirstOrThrow();

    if (dados.inquilinos && dados.inquilinos.length > 0) {
      await this.substituirInquilinos(row.id, dados.inquilinos, tx);
    }

    const dto = await this.carregarContrato(tx, row.id);
    if (!dto) {
      throw new Error("Falha ao carregar contrato recém-criado");
    }
    return dto;
  }

  async substituirInquilinos(
    contratoId: number,
    inquilinos: readonly CotaInquilinoInput[],
    tx: Transaction<BancoDados>,
  ): Promise<ContratoDto | null> {
    await tx.deleteFrom("contrato_inquilinos").where("contrato_id", "=", contratoId).execute();
    if (inquilinos.length > 0) {
      await tx
        .insertInto("contrato_inquilinos")
        .values(
          inquilinos.map((i) => ({
            contrato_id: contratoId,
            pessoa_id: i.pessoa_id,
            cota_pb: i.cota_pb,
            ativo: true,
          })),
        )
        .execute();
    }
    await tx
      .updateTable("contratos")
      .set({ atualizado_em: new Date() })
      .where("id", "=", contratoId)
      .where("deletado_em", "is", null)
      .executeTakeFirst();

    return this.carregarContrato(tx, contratoId);
  }

  async atualizarComVersao(
    id: number,
    dados: AtualizarContratoInput,
    camposValidados: Record<string, unknown> | undefined,
    tx: Transaction<BancoDados>,
  ): Promise<ContratoDto | null> {
    const patch: Record<string, unknown> = { atualizado_em: new Date() };
    if (dados.tipo_locacao !== undefined) patch.tipo_locacao = dados.tipo_locacao;
    if (dados.inicio !== undefined) patch.inicio = dados.inicio;
    if (dados.fim !== undefined) patch.fim = dados.fim;
    if (dados.data_base !== undefined) patch.data_base = dados.data_base;
    if (dados.dia_vencimento !== undefined) patch.dia_vencimento = dados.dia_vencimento;
    if (dados.aluguel_centavos !== undefined) patch.aluguel_centavos = dados.aluguel_centavos;
    if (dados.taxa_adm_pb !== undefined) patch.taxa_adm_pb = dados.taxa_adm_pb;
    if (dados.indice_reajuste !== undefined) patch.indice_reajuste = dados.indice_reajuste;
    if (dados.multa_rescisao_meses !== undefined) {
      patch.multa_rescisao_meses = dados.multa_rescisao_meses;
    }
    if (dados.multa_rescisao_centavos !== undefined) {
      patch.multa_rescisao_centavos = dados.multa_rescisao_centavos;
    }
    if (dados.status !== undefined) {
      patch.status = dados.status;
      if (dados.status === "encerrado") {
        patch.encerrado_em = new Date();
      }
    }
    if (dados.observacoes !== undefined) patch.observacoes = dados.observacoes;
    if (camposValidados !== undefined) patch.campos = JSON.stringify(camposValidados);

    const res = await tx
      .updateTable("contratos")
      .set(patch)
      .where("id", "=", id)
      .where("versao", "=", dados.versao)
      .where("deletado_em", "is", null)
      .returning("id")
      .executeTakeFirst();

    if (!res) {
      return null;
    }
    return this.carregarContrato(tx, id);
  }

  async marcarAtivo(
    id: number,
    imovelId: number,
    tx: Transaction<BancoDados>,
  ): Promise<ContratoDto> {
    const agora = new Date();
    await tx
      .updateTable("contratos")
      .set({
        status: "ativo",
        ativado_em: agora,
        atualizado_em: agora,
      })
      .where("id", "=", id)
      .where("deletado_em", "is", null)
      .executeTakeFirstOrThrow();

    await tx
      .updateTable("imoveis")
      .set({ locado: true, atualizado_em: agora })
      .where("id", "=", imovelId)
      .executeTakeFirst();

    const dto = await this.carregarContrato(tx, id);
    if (!dto) {
      throw new Error("Contrato não encontrado após ativação");
    }
    return dto;
  }

  async marcarRescindido(
    id: number,
    imovelId: number,
    tx: Transaction<BancoDados>,
  ): Promise<ContratoDto> {
    const agora = new Date();
    await tx
      .updateTable("contratos")
      .set({
        status: "rescindido",
        encerrado_em: agora,
        atualizado_em: agora,
      })
      .where("id", "=", id)
      .where("deletado_em", "is", null)
      .executeTakeFirstOrThrow();

    await this.sincronizarLocacaoImovel(imovelId, tx);

    const dto = await this.carregarContrato(tx, id);
    if (!dto) {
      throw new Error("Contrato não encontrado após rescisão");
    }
    return dto;
  }

  async sincronizarLocacaoImovel(imovelId: number, tx: Transaction<BancoDados>): Promise<void> {
    const ativos = await tx
      .selectFrom("contratos")
      .select(sql<number>`count(*)::int`.as("total"))
      .where("imovel_id", "=", imovelId)
      .where("deletado_em", "is", null)
      .where("status", "in", ["ativo", "em_renovacao"])
      .executeTakeFirst();

    await tx
      .updateTable("imoveis")
      .set({ locado: (ativos?.total ?? 0) > 0, atualizado_em: new Date() })
      .where("id", "=", imovelId)
      .executeTakeFirst();
  }

  async listarDependencias(contratoId: number, tx: Transaction<BancoDados>): Promise<string[]> {
    const deps: string[] = [];
    const tabelas: Array<{ tabela: string; descricao: string }> = [
      { tabela: "cobrancas", descricao: "Cobrança vinculada" },
      { tabela: "vistorias", descricao: "Vistoria vinculada" },
      { tabela: "manutencoes", descricao: "Manutenção vinculada" },
      { tabela: "seguros", descricao: "Seguro vinculado" },
      { tabela: "trocas_titularidade", descricao: "Troca de titularidade vinculada" },
      { tabela: "reajustes", descricao: "Reajuste vinculado" },
    ];
    for (const item of tabelas) {
      const exists = await sql<{ reg: string | null }>`
        SELECT to_regclass(${`public.${item.tabela}`})::text AS reg
      `.execute(tx);
      if (!exists.rows[0]?.reg) {
        continue;
      }
      const res = await sql<{ total: number }>`
        SELECT count(*)::int AS total
        FROM ${sql.table(`public.${item.tabela}`)}
        WHERE contrato_id = ${contratoId}
      `.execute(tx);
      if ((res.rows[0]?.total ?? 0) > 0) {
        deps.push(item.descricao);
      }
    }
    return deps;
  }

  async moverParaLixeira(contratoId: number, tx: Transaction<BancoDados>): Promise<boolean> {
    return marcarComoDeletado(tx, "contratos", contratoId);
  }
}
