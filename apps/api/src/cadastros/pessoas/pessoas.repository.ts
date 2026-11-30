import { Inject, Injectable } from "@nestjs/common";
import {
  type AtualizarPessoaInput,
  type CriarPessoaInput,
  type FiltroPessoasInput,
  type PapelPessoa,
  sanitizarParaAuditoria,
  type TipoPessoa,
} from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { escaparLike } from "../../shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";
import { marcarComoDeletado } from "../../shared-kernel/soft-delete.js";

export interface PessoaDto {
  id: number;
  codigo: string;
  tipo_pessoa: TipoPessoa;
  nome: string;
  cpf_cnpj: string | null;
  telefone: string | null;
  email: string | null;
  emails_extras: string[];
  nascimento: string | null;
  rg: string | null;
  profissao: string | null;
  endereco: Record<string, unknown> | null;
  observacoes: string | null;
  papel_principal: PapelPessoa;
  papeis: PapelPessoa[];
  pendente: boolean;
  campos: Record<string, unknown>;
  versao: number;
  criado_em: string;
  atualizado_em: string;
  deletado_em: string | null;
  dados_proprietario?: {
    pix_chave: string | null;
    banco: string | null;
    agencia: string | null;
    conta: string | null;
    dia_repasse: number | null;
  };
  dados_inquilino?: {
    imovel_referencia_id: number;
    portal_origem_id: number;
    renda_centavos: string | null;
    garantia_observacao: string | null;
  };
  dados_corretor?: { creci: string | null; usuario_id: number | null };
  dados_fornecedor?: { ramo: string | null };
  dados_fiador?: {
    renda_centavos: string | null;
    patrimonio_centavos: string | null;
  };
  dados_prestador?: {
    servico_prestado: string | null;
    observacoes_internas: string | null;
  };
}

export interface AvaliacaoPrestadorDto {
  id: number;
  pessoa_id: number;
  nota: number;
  comentario: string | null;
  autor_id: number | null;
  criado_em: string;
}

type DadosSubpapeis = {
  dados_proprietario?: CriarPessoaInput["dados_proprietario"];
  dados_inquilino?: CriarPessoaInput["dados_inquilino"];
  dados_corretor?: CriarPessoaInput["dados_corretor"];
  dados_fornecedor?: CriarPessoaInput["dados_fornecedor"];
  dados_fiador?: CriarPessoaInput["dados_fiador"];
  dados_prestador?: CriarPessoaInput["dados_prestador"];
};

@Injectable()
export class PessoasRepository {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível em PessoasRepository");
    }
    return this.db;
  }

  private async carregarFichasPorIds(
    executor: Kysely<BancoDados> | Transaction<BancoDados>,
    ids: number[],
    incluirDeletado = false,
  ): Promise<PessoaDto[]> {
    if (ids.length === 0) {
      return [];
    }
    let q = executor.selectFrom("pessoas").selectAll().where("id", "in", ids);
    if (!incluirDeletado) {
      q = q.where("deletado_em", "is", null);
    }
    const bases = await q.execute();
    if (bases.length === 0) {
      return [];
    }

    const papeisRows = await executor
      .selectFrom("pessoa_papeis")
      .select(["pessoa_id", "papel"])
      .where("pessoa_id", "in", ids)
      .orderBy("criado_em", "asc")
      .execute();

    const papeisPorPessoa = new Map<number, PapelPessoa[]>();
    const papeisPresentes = new Set<PapelPessoa>();
    for (const row of papeisRows) {
      const lista = papeisPorPessoa.get(row.pessoa_id) ?? [];
      lista.push(row.papel);
      papeisPorPessoa.set(row.pessoa_id, lista);
      papeisPresentes.add(row.papel);
    }

    const [propsRows, inqsRows, corsRows, fornsRows, fiasRows, prestsRows] = await Promise.all([
      papeisPresentes.has("proprietario")
        ? executor
            .selectFrom("pessoa_proprietario")
            .selectAll()
            .where("pessoa_id", "in", ids)
            .execute()
        : Promise.resolve([]),
      papeisPresentes.has("inquilino")
        ? executor
            .selectFrom("pessoa_inquilino")
            .selectAll()
            .where("pessoa_id", "in", ids)
            .execute()
        : Promise.resolve([]),
      papeisPresentes.has("corretor")
        ? executor.selectFrom("pessoa_corretor").selectAll().where("pessoa_id", "in", ids).execute()
        : Promise.resolve([]),
      papeisPresentes.has("fornecedor")
        ? executor
            .selectFrom("pessoa_fornecedor")
            .selectAll()
            .where("pessoa_id", "in", ids)
            .execute()
        : Promise.resolve([]),
      papeisPresentes.has("fiador")
        ? executor.selectFrom("pessoa_fiador").selectAll().where("pessoa_id", "in", ids).execute()
        : Promise.resolve([]),
      papeisPresentes.has("prestador")
        ? executor
            .selectFrom("pessoa_prestador")
            .selectAll()
            .where("pessoa_id", "in", ids)
            .execute()
        : Promise.resolve([]),
    ]);

    const propPorId = new Map(propsRows.map((r) => [r.pessoa_id, r]));
    const inqPorId = new Map(inqsRows.map((r) => [r.pessoa_id, r]));
    const corPorId = new Map(corsRows.map((r) => [r.pessoa_id, r]));
    const fornPorId = new Map(fornsRows.map((r) => [r.pessoa_id, r]));
    const fiaPorId = new Map(fiasRows.map((r) => [r.pessoa_id, r]));
    const prestPorId = new Map(prestsRows.map((r) => [r.pessoa_id, r]));

    const dtoPorId = new Map<number, PessoaDto>();
    for (const base of bases) {
      const papeis = papeisPorPessoa.get(base.id) ?? [];
      const dto: PessoaDto = {
        id: base.id,
        codigo: base.codigo,
        tipo_pessoa: base.tipo_pessoa,
        nome: base.nome,
        cpf_cnpj: base.cpf_cnpj,
        telefone: base.telefone,
        email: base.email,
        emails_extras: Array.isArray(base.emails_extras) ? (base.emails_extras as string[]) : [],
        nascimento: base.nascimento,
        rg: base.rg,
        profissao: base.profissao,
        endereco:
          base.endereco && typeof base.endereco === "object"
            ? (base.endereco as Record<string, unknown>)
            : null,
        observacoes: base.observacoes,
        papel_principal: base.papel_principal,
        papeis,
        pendente: base.pendente,
        campos:
          base.campos && typeof base.campos === "object"
            ? (base.campos as Record<string, unknown>)
            : {},
        versao: base.versao,
        criado_em: base.criado_em.toISOString(),
        atualizado_em: base.atualizado_em.toISOString(),
        deletado_em: base.deletado_em ? base.deletado_em.toISOString() : null,
      };

      const prop = papeis.includes("proprietario") ? propPorId.get(base.id) : undefined;
      if (prop) {
        dto.dados_proprietario = {
          pix_chave: prop.pix_chave,
          banco: prop.banco,
          agencia: prop.agencia,
          conta: prop.conta,
          dia_repasse: prop.dia_repasse,
        };
      }
      const inq = papeis.includes("inquilino") ? inqPorId.get(base.id) : undefined;
      if (inq) {
        dto.dados_inquilino = {
          imovel_referencia_id: inq.imovel_referencia_id,
          portal_origem_id: inq.portal_origem_id,
          renda_centavos: inq.renda_centavos !== null ? inq.renda_centavos.toString() : null,
          garantia_observacao: inq.garantia_observacao,
        };
      }
      const cor = papeis.includes("corretor") ? corPorId.get(base.id) : undefined;
      if (cor) {
        dto.dados_corretor = { creci: cor.creci, usuario_id: cor.usuario_id };
      }
      const forn = papeis.includes("fornecedor") ? fornPorId.get(base.id) : undefined;
      if (forn) {
        dto.dados_fornecedor = { ramo: forn.ramo };
      }
      const fia = papeis.includes("fiador") ? fiaPorId.get(base.id) : undefined;
      if (fia) {
        dto.dados_fiador = {
          renda_centavos: fia.renda_centavos !== null ? fia.renda_centavos.toString() : null,
          patrimonio_centavos:
            fia.patrimonio_centavos !== null ? fia.patrimonio_centavos.toString() : null,
        };
      }
      const prest = papeis.includes("prestador") ? prestPorId.get(base.id) : undefined;
      if (prest) {
        dto.dados_prestador = {
          servico_prestado: prest.servico_prestado,
          observacoes_internas: prest.observacoes_internas,
        };
      }
      dtoPorId.set(base.id, dto);
    }

    return ids.map((id) => dtoPorId.get(id)).filter((d): d is PessoaDto => d !== undefined);
  }

  private async carregarFichaCompleta(
    executor: Kysely<BancoDados> | Transaction<BancoDados>,
    id: number,
    incluirDeletado = false,
  ): Promise<PessoaDto | null> {
    const lista = await this.carregarFichasPorIds(executor, [id], incluirDeletado);
    return lista[0] ?? null;
  }

  async buscarPorId(
    id: number,
    executor?: Kysely<BancoDados> | Transaction<BancoDados>,
    incluirDeletado = false,
  ): Promise<PessoaDto | null> {
    const lista = await this.carregarFichasPorIds(
      executor ?? this.exigirBanco(),
      [id],
      incluirDeletado,
    );
    return lista[0] ?? null;
  }

  async buscarPorCpfCnpj(cpfCnpj: string, tx: Transaction<BancoDados>): Promise<number | null> {
    const row = await tx
      .selectFrom("pessoas")
      .select("id")
      .where("cpf_cnpj", "=", cpfCnpj)
      .executeTakeFirst();
    return row?.id ?? null;
  }

  async listar(filtros: FiltroPessoasInput): Promise<{
    dados: PessoaDto[];
    pagina: number;
    limite: number;
    total: number;
  }> {
    const db = this.exigirBanco();
    const aplicarFiltros = <T extends ReturnType<typeof db.selectFrom<"pessoas">>>(qb: T) => {
      let q = qb;
      if (filtros.lixeira) {
        q = q.where("deletado_em", "is not", null) as T;
      } else {
        q = q.where("deletado_em", "is", null) as T;
      }
      if (filtros.pendente !== undefined) {
        q = q.where("pendente", "=", filtros.pendente) as T;
      }
      if (filtros.papel) {
        const papel = filtros.papel;
        q = q.where(
          sql<boolean>`EXISTS (SELECT 1 FROM public.pessoa_papeis pp WHERE pp.pessoa_id = pessoas.id AND pp.papel = ${papel})`,
          "=",
          true,
        ) as T;
      }
      if (filtros.q) {
        const termo = `%${escaparLike(filtros.q.toLowerCase())}%`;
        q = q.where((eb) =>
          eb.or([
            eb(sql<boolean>`lower(nome) LIKE ${termo} ESCAPE '\\'`, "=", true),
            eb(sql<boolean>`lower(codigo) LIKE ${termo} ESCAPE '\\'`, "=", true),
            eb(sql<boolean>`coalesce(cpf_cnpj, '') LIKE ${termo} ESCAPE '\\'`, "=", true),
            eb(sql<boolean>`lower(coalesce(email, '')) LIKE ${termo} ESCAPE '\\'`, "=", true),
          ]),
        ) as T;
      }
      return q;
    };

    const contagem = await aplicarFiltros(db.selectFrom("pessoas"))
      .select(sql<number>`count(*)::int`.as("total"))
      .executeTakeFirst();

    const offset = (filtros.pagina - 1) * filtros.limite;
    const ids = await aplicarFiltros(db.selectFrom("pessoas"))
      .select("id")
      .orderBy("id", "desc")
      .limit(filtros.limite)
      .offset(offset)
      .execute();

    const dados = await this.carregarFichasPorIds(
      db,
      ids.map((item) => item.id),
      filtros.lixeira,
    );

    return {
      dados,
      pagina: filtros.pagina,
      limite: filtros.limite,
      total: contagem?.total ?? 0,
    };
  }

  async portalExiste(portalId: number, tx: Transaction<BancoDados>): Promise<boolean> {
    const row = await tx
      .selectFrom("listas_sistema")
      .select("id")
      .where("id", "=", portalId)
      .where("lista", "=", "portais_origem")
      .executeTakeFirst();
    return Boolean(row);
  }

  async imovelReferenciaExisteSeTabelaCriada(
    imovelId: number,
    tx: Transaction<BancoDados>,
  ): Promise<boolean> {
    const tabela = await sql<{ reg: string | null }>`
      SELECT to_regclass('public.imoveis')::text AS reg
    `.execute(tx);
    if (!tabela.rows[0]?.reg) {
      return true;
    }
    const row = await sql<{ id: number }>`
      SELECT id FROM public.imoveis WHERE id = ${imovelId} AND deletado_em IS NULL
    `.execute(tx);
    return row.rows.length > 0;
  }

  async gravarDadosPapel(
    pessoaId: number,
    papel: PapelPessoa,
    dados: DadosSubpapeis,
    tx: Transaction<BancoDados>,
  ): Promise<void> {
    await tx
      .insertInto("pessoa_papeis")
      .values({ pessoa_id: pessoaId, papel })
      .onConflict((oc) => oc.columns(["pessoa_id", "papel"]).doNothing())
      .execute();

    switch (papel) {
      case "proprietario": {
        const d = dados.dados_proprietario ?? {};
        const patch = {
          ...(d.pix_chave !== undefined ? { pix_chave: d.pix_chave } : {}),
          ...(d.banco !== undefined ? { banco: d.banco } : {}),
          ...(d.agencia !== undefined ? { agencia: d.agencia } : {}),
          ...(d.conta !== undefined ? { conta: d.conta } : {}),
          ...(d.dia_repasse !== undefined ? { dia_repasse: d.dia_repasse } : {}),
        };
        await tx
          .insertInto("pessoa_proprietario")
          .values({
            pessoa_id: pessoaId,
            pix_chave: d.pix_chave ?? null,
            banco: d.banco ?? null,
            agencia: d.agencia ?? null,
            conta: d.conta ?? null,
            dia_repasse: d.dia_repasse ?? null,
          })
          .onConflict((oc) =>
            Object.keys(patch).length > 0
              ? oc.column("pessoa_id").doUpdateSet(patch)
              : oc.column("pessoa_id").doNothing(),
          )
          .execute();
        break;
      }
      case "inquilino": {
        if (!dados.dados_inquilino) {
          throw new Error("dados_inquilino obrigatório para papel inquilino");
        }
        const d = dados.dados_inquilino;
        const renda =
          d.renda_centavos !== undefined && d.renda_centavos !== null
            ? BigInt(d.renda_centavos)
            : null;
        await tx
          .insertInto("pessoa_inquilino")
          .values({
            pessoa_id: pessoaId,
            imovel_referencia_id: d.imovel_referencia_id,
            portal_origem_id: d.portal_origem_id,
            renda_centavos: renda,
            garantia_observacao: d.garantia_observacao ?? null,
          })
          .onConflict((oc) =>
            oc.column("pessoa_id").doUpdateSet({
              imovel_referencia_id: d.imovel_referencia_id,
              portal_origem_id: d.portal_origem_id,
              ...(d.renda_centavos !== undefined ? { renda_centavos: renda } : {}),
              ...(d.garantia_observacao !== undefined
                ? { garantia_observacao: d.garantia_observacao }
                : {}),
            }),
          )
          .execute();
        break;
      }
      case "corretor": {
        const d = dados.dados_corretor ?? {};
        const patch = {
          ...(d.creci !== undefined ? { creci: d.creci } : {}),
          ...(d.usuario_id !== undefined ? { usuario_id: d.usuario_id } : {}),
        };
        await tx
          .insertInto("pessoa_corretor")
          .values({
            pessoa_id: pessoaId,
            creci: d.creci ?? null,
            usuario_id: d.usuario_id ?? null,
          })
          .onConflict((oc) =>
            Object.keys(patch).length > 0
              ? oc.column("pessoa_id").doUpdateSet(patch)
              : oc.column("pessoa_id").doNothing(),
          )
          .execute();
        break;
      }
      case "fornecedor": {
        const d = dados.dados_fornecedor ?? {};
        const patch = { ...(d.ramo !== undefined ? { ramo: d.ramo } : {}) };
        await tx
          .insertInto("pessoa_fornecedor")
          .values({ pessoa_id: pessoaId, ramo: d.ramo ?? null })
          .onConflict((oc) =>
            Object.keys(patch).length > 0
              ? oc.column("pessoa_id").doUpdateSet(patch)
              : oc.column("pessoa_id").doNothing(),
          )
          .execute();
        break;
      }
      case "fiador": {
        const d = dados.dados_fiador ?? {};
        const renda =
          d.renda_centavos !== undefined && d.renda_centavos !== null
            ? BigInt(d.renda_centavos)
            : null;
        const patrimonio =
          d.patrimonio_centavos !== undefined && d.patrimonio_centavos !== null
            ? BigInt(d.patrimonio_centavos)
            : null;
        const patch = {
          ...(d.renda_centavos !== undefined ? { renda_centavos: renda } : {}),
          ...(d.patrimonio_centavos !== undefined ? { patrimonio_centavos: patrimonio } : {}),
        };
        await tx
          .insertInto("pessoa_fiador")
          .values({
            pessoa_id: pessoaId,
            renda_centavos: renda,
            patrimonio_centavos: patrimonio,
          })
          .onConflict((oc) =>
            Object.keys(patch).length > 0
              ? oc.column("pessoa_id").doUpdateSet(patch)
              : oc.column("pessoa_id").doNothing(),
          )
          .execute();
        break;
      }
      case "prestador": {
        const d = dados.dados_prestador ?? {};
        const patch = {
          ...(d.servico_prestado !== undefined ? { servico_prestado: d.servico_prestado } : {}),
          ...(d.observacoes_internas !== undefined
            ? { observacoes_internas: d.observacoes_internas }
            : {}),
        };
        await tx
          .insertInto("pessoa_prestador")
          .values({
            pessoa_id: pessoaId,
            servico_prestado: d.servico_prestado ?? null,
            observacoes_internas: d.observacoes_internas ?? null,
          })
          .onConflict((oc) =>
            Object.keys(patch).length > 0
              ? oc.column("pessoa_id").doUpdateSet(patch)
              : oc.column("pessoa_id").doNothing(),
          )
          .execute();
        break;
      }
    }
  }

  async inserir(
    dados: CriarPessoaInput & { codigo: string; criadoPor: number | null },
    camposValidados: Record<string, unknown>,
    tx: Transaction<BancoDados>,
  ): Promise<PessoaDto> {
    const inserida = await tx
      .insertInto("pessoas")
      .values({
        codigo: dados.codigo,
        tipo_pessoa: dados.tipo_pessoa,
        nome: dados.nome.trim(),
        cpf_cnpj: dados.cpf_cnpj,
        telefone: dados.telefone,
        email: dados.email,
        emails_extras: JSON.stringify(dados.emails_extras),
        nascimento: dados.nascimento ?? null,
        rg: dados.rg ?? null,
        profissao: dados.profissao ?? null,
        endereco: dados.endereco ? JSON.stringify(dados.endereco) : null,
        observacoes: dados.observacoes ?? null,
        papel_principal: dados.papel_principal,
        pendente: dados.pendente,
        campos: JSON.stringify(camposValidados),
        criado_por: dados.criadoPor,
      })
      .returning("id")
      .executeTakeFirstOrThrow();

    for (const papel of dados.papeis) {
      await this.gravarDadosPapel(inserida.id, papel, dados, tx);
    }

    const completa = await this.carregarFichaCompleta(tx, inserida.id);
    if (!completa) {
      throw new Error("Falha ao recarregar pessoa recém-criada");
    }
    return completa;
  }

  async atualizarComVersao(
    id: number,
    dados: AtualizarPessoaInput,
    normalizados: {
      cpf_cnpj?: string | null;
      telefone?: string | null;
      email?: string | null;
      emails_extras?: string[];
      campos?: Record<string, unknown>;
    },
    papeisAtuais: readonly PapelPessoa[],
    tx: Transaction<BancoDados>,
  ): Promise<PessoaDto | null> {
    const atualizada = await tx
      .updateTable("pessoas")
      .set({
        ...(dados.nome !== undefined ? { nome: dados.nome.trim() } : {}),
        ...(normalizados.cpf_cnpj !== undefined ? { cpf_cnpj: normalizados.cpf_cnpj } : {}),
        ...(normalizados.telefone !== undefined ? { telefone: normalizados.telefone } : {}),
        ...(normalizados.email !== undefined ? { email: normalizados.email } : {}),
        ...(normalizados.emails_extras !== undefined
          ? { emails_extras: JSON.stringify(normalizados.emails_extras) }
          : {}),
        ...(dados.nascimento !== undefined ? { nascimento: dados.nascimento } : {}),
        ...(dados.rg !== undefined ? { rg: dados.rg } : {}),
        ...(dados.profissao !== undefined ? { profissao: dados.profissao } : {}),
        ...(dados.endereco !== undefined
          ? { endereco: dados.endereco ? JSON.stringify(dados.endereco) : null }
          : {}),
        ...(dados.observacoes !== undefined ? { observacoes: dados.observacoes } : {}),
        ...(normalizados.campos !== undefined
          ? { campos: JSON.stringify(normalizados.campos) }
          : {}),
      })
      .where("id", "=", id)
      .where("versao", "=", dados.versao)
      .where("deletado_em", "is", null)
      .returning("id")
      .executeTakeFirst();

    if (!atualizada) {
      return null;
    }

    const subpapeis: Array<[PapelPessoa, unknown]> = [
      ["proprietario", dados.dados_proprietario],
      ["inquilino", dados.dados_inquilino],
      ["corretor", dados.dados_corretor],
      ["fornecedor", dados.dados_fornecedor],
      ["fiador", dados.dados_fiador],
      ["prestador", dados.dados_prestador],
    ];
    for (const [papel, payload] of subpapeis) {
      if (payload !== undefined && papeisAtuais.includes(papel)) {
        await this.gravarDadosPapel(id, papel, dados, tx);
      }
    }

    return this.carregarFichaCompleta(tx, id);
  }

  async removerPapel(
    pessoaId: number,
    papel: PapelPessoa,
    tx: Transaction<BancoDados>,
  ): Promise<void> {
    const tabelaPorPapel: Record<PapelPessoa, string> = {
      proprietario: "pessoa_proprietario",
      inquilino: "pessoa_inquilino",
      corretor: "pessoa_corretor",
      fornecedor: "pessoa_fornecedor",
      fiador: "pessoa_fiador",
      prestador: "pessoa_prestador",
    };
    const tabela = tabelaPorPapel[papel];
    await sql`DELETE FROM ${sql.table(`public.${tabela}`)} WHERE pessoa_id = ${pessoaId}`.execute(
      tx,
    );
    await tx
      .deleteFrom("pessoa_papeis")
      .where("pessoa_id", "=", pessoaId)
      .where("papel", "=", papel)
      .execute();
  }

  async inserirAvaliacao(
    pessoaId: number,
    nota: number,
    comentario: string | null,
    autorId: number | null,
    tx: Transaction<BancoDados>,
  ): Promise<AvaliacaoPrestadorDto> {
    const row = await tx
      .insertInto("prestador_avaliacoes")
      .values({
        pessoa_id: pessoaId,
        papel: "prestador",
        nota,
        comentario,
        autor_id: autorId,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return {
      id: row.id,
      pessoa_id: row.pessoa_id,
      nota: row.nota,
      comentario: row.comentario,
      autor_id: row.autor_id,
      criado_em: row.criado_em.toISOString(),
    };
  }

  async listarLinhaDoTempo(pessoaId: number) {
    const db = this.exigirBanco();
    const auditorias = await db
      .selectFrom("auditoria")
      .select(["id", "criado_em", "acao", "usuario_id", "depois"])
      .where("entidade", "=", "pessoa")
      .where("entidade_id", "=", String(pessoaId))
      .orderBy("criado_em", "desc")
      .limit(100)
      .execute();

    const avaliacoes = await db
      .selectFrom("prestador_avaliacoes")
      .selectAll()
      .where("pessoa_id", "=", pessoaId)
      .orderBy("criado_em", "desc")
      .limit(50)
      .execute();

    const eventos = [
      ...auditorias.map((a) => ({
        tipo: "auditoria" as const,
        id: a.id.toString(),
        data: a.criado_em.toISOString(),
        titulo: `Ação: ${a.acao}`,
        detalhe: sanitizarParaAuditoria(a.depois),
      })),
      ...avaliacoes.map((av) => ({
        tipo: "avaliacao_prestador" as const,
        id: String(av.id),
        data: av.criado_em.toISOString(),
        titulo: `Avaliação nota ${av.nota}/5`,
        detalhe: { nota: av.nota, comentario: av.comentario },
      })),
    ];

    return eventos.sort((a, b) => b.data.localeCompare(a.data));
  }

  async listarDependencias(
    pessoaId: number,
    tx: Transaction<BancoDados>,
    somentePapel?: PapelPessoa,
  ): Promise<string[]> {
    const checagens: Array<{
      tabela: string;
      coluna: string;
      descricao: string;
      papel?: PapelPessoa;
      filtroExtra?: string;
    }> = [
      {
        tabela: "imovel_proprietarios",
        coluna: "pessoa_id",
        descricao: "Proprietário vinculado a imóvel",
        papel: "proprietario",
        filtroExtra: "AND ativo = true",
      },
      {
        tabela: "contrato_inquilinos",
        coluna: "pessoa_id",
        descricao: "Inquilino vinculado a contrato",
        papel: "inquilino",
      },
      {
        tabela: "contratos",
        coluna: "fiador_id",
        descricao: "Fiador vinculado a contrato",
        papel: "fiador",
      },
      {
        tabela: "leads",
        coluna: "corretor_id",
        descricao: "Corretor responsável por lead",
        papel: "corretor",
      },
      {
        tabela: "manutencoes",
        coluna: "prestador_id",
        descricao: "Prestador vinculado a manutenção",
        papel: "prestador",
      },
      {
        tabela: "despesas",
        coluna: "favorecido_id",
        descricao: "Favorecido em despesa",
        papel: "fornecedor",
      },
    ];

    const encontradas: string[] = [];
    for (const item of checagens) {
      if (somentePapel && item.papel && item.papel !== somentePapel) {
        continue;
      }
      const exists = await sql<{ reg: string | null }>`
        SELECT to_regclass(${`public.${item.tabela}`})::text AS reg
      `.execute(tx);
      if (!exists.rows[0]?.reg) {
        continue;
      }
      const extra = item.filtroExtra ?? "";
      const res = await sql<{ total: number }>`
        SELECT count(*)::int AS total
        FROM ${sql.table(`public.${item.tabela}`)}
        WHERE ${sql.ref(item.coluna)} = ${pessoaId} ${sql.raw(extra)}
      `.execute(tx);
      if ((res.rows[0]?.total ?? 0) > 0) {
        encontradas.push(item.descricao);
      }
    }
    return encontradas;
  }

  async moverParaLixeira(pessoaId: number, tx: Transaction<BancoDados>): Promise<boolean> {
    return marcarComoDeletado(tx, "pessoas", pessoaId);
  }

  async listarPendentes(conn?: Kysely<BancoDados> | Transaction<BancoDados>) {
    const c = conn ?? this.exigirBanco();
    return c
      .selectFrom("pessoas")
      .select([
        "id",
        "codigo",
        "tipo_pessoa",
        "nome",
        "cpf_cnpj",
        "telefone",
        "email",
        "papel_principal",
        "versao",
        "criado_em",
      ])
      .where("deletado_em", "is", null)
      .where("pendente", "=", true)
      .orderBy("id", "desc")
      .execute();
  }

  async contarCorretoresElegiveisRodizio(
    conn?: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<number> {
    const c = conn ?? this.exigirBanco();
    const res = await c
      .selectFrom("pessoas as p")
      .innerJoin("pessoa_papeis as pp", "pp.pessoa_id", "p.id")
      .select(sql<number>`count(DISTINCT p.id)::int`.as("total"))
      .where("p.deletado_em", "is", null)
      .where("p.pendente", "=", false)
      .where("pp.papel", "=", "corretor")
      .executeTakeFirst();
    return res?.total ?? 0;
  }

  async concluirPessoa(
    id: number,
    versaoAtual: number,
    tx: Transaction<BancoDados>,
  ): Promise<PessoaDto | null> {
    const res = await tx
      .updateTable("pessoas")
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
    return this.carregarFichaCompleta(tx, id);
  }

  /**
   * Anonimiza todos os dados pessoais e bancários do titular (LGPD Art. 18, IV/VI),
   * preservando a linha e o código para integridade fiscal e contratual.
   */
  async anonimizarPessoa(
    id: number,
    codigo: string,
    versaoAtual: number,
    tx: Transaction<BancoDados>,
  ): Promise<PessoaDto | null> {
    const agora = new Date();
    const res = await tx
      .updateTable("pessoas")
      .set({
        nome: `Titular Anonimizado (${codigo})`,
        cpf_cnpj: null,
        telefone: null,
        email: null,
        emails_extras: sql`'[]'::jsonb`,
        nascimento: null,
        rg: null,
        profissao: null,
        endereco: null,
        observacoes: null,
        campos: sql`'{}'::jsonb`,
        versao: versaoAtual + 1,
        atualizado_em: agora,
      })
      .where("id", "=", id)
      .where("versao", "=", versaoAtual)
      .where("deletado_em", "is", null)
      .returning("id")
      .executeTakeFirst();

    if (!res) {
      return null;
    }

    await Promise.all([
      tx
        .updateTable("pessoa_proprietario")
        .set({ pix_chave: null, banco: null, agencia: null, conta: null })
        .where("pessoa_id", "=", id)
        .execute(),
      tx
        .updateTable("pessoa_inquilino")
        .set({ renda_centavos: null, garantia_observacao: null })
        .where("pessoa_id", "=", id)
        .execute(),
      tx
        .updateTable("pessoa_fiador")
        .set({ renda_centavos: null, patrimonio_centavos: null })
        .where("pessoa_id", "=", id)
        .execute(),
      tx
        .updateTable("pessoa_prestador")
        .set({ observacoes_internas: null })
        .where("pessoa_id", "=", id)
        .execute(),
    ]);

    return this.carregarFichaCompleta(tx, id);
  }
}
