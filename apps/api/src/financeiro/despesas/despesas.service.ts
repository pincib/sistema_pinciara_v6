import { Inject, Injectable } from "@nestjs/common";
import {
  type CriarDespesaInput,
  type CriarDespesasRecorrentesInput,
  calcularDataVencimentoBase,
  DominioErro,
  dataHojeSaoPaulo,
  extrairCompetencia,
  type FiltroDespesasInput,
  type PagarDespesaInput,
  somarMesesCompetencia,
} from "@pinciara/shared";
import { type Kysely, type Selectable, sql, type Transaction } from "kysely";
import type { BancoDados, DespesasTabela } from "../../../db/types.js";
import { type AtorAuditoria, AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import { gerarProximoCodigo } from "../../shared-kernel/sequencias.js";
import { RazaoService } from "../razao/razao.service.js";

export interface DespesaDto {
  id: number;
  codigo: string;
  imovel_id: number;
  contrato_id: number | null;
  categoria: string;
  descricao: string;
  valor_centavos: string;
  vencimento: string;
  competencia: string;
  favorecido: string;
  favorecido_id: number | null;
  recobrar: boolean;
  recorrencia_id: number | null;
  status: string;
  paga_em: string | null;
  motivo_cancelamento: string | null;
  observacoes: string | null;
  versao: number;
  criado_em: string;
  atualizado_em: string;
  aviso: "possivel_duplicada" | null;
  duplicada_de_id?: number | null;
}

function mapearDespesa(
  row: Selectable<DespesasTabela>,
  duplicadaDeId: number | null = null,
): DespesaDto {
  return {
    id: row.id,
    codigo: row.codigo,
    imovel_id: row.imovel_id,
    contrato_id: row.contrato_id,
    categoria: row.categoria,
    descricao: row.descricao,
    valor_centavos: row.valor_centavos.toString(),
    vencimento: row.vencimento,
    competencia: row.competencia,
    favorecido: row.favorecido,
    favorecido_id: row.favorecido_id,
    recobrar: row.recobrar,
    recorrencia_id: row.recorrencia_id,
    status: row.status,
    paga_em: row.paga_em,
    motivo_cancelamento: row.motivo_cancelamento,
    observacoes: row.observacoes,
    versao: row.versao,
    criado_em: row.criado_em.toISOString(),
    atualizado_em: row.atualizado_em.toISOString(),
    aviso: duplicadaDeId !== null ? "possivel_duplicada" : null,
    ...(duplicadaDeId !== null ? { duplicada_de_id: duplicadaDeId } : {}),
  };
}

@Injectable()
export class DespesasService {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados>,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
    @Inject(RazaoService) private readonly razaoService: RazaoService,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  private async validarImovelEContrato(
    tx: Transaction<BancoDados>,
    imovelId: number,
    contratoId?: number | null,
  ): Promise<void> {
    const imovel = await tx
      .selectFrom("imoveis")
      .select("id")
      .where("id", "=", imovelId)
      .where("deletado_em", "is", null)
      .executeTakeFirst();
    if (!imovel) {
      throw new DominioErro("NAO_ENCONTRADO", "Imóvel não encontrado para a despesa");
    }

    if (contratoId !== undefined && contratoId !== null) {
      const contrato = await tx
        .selectFrom("contratos")
        .select(["id", "imovel_id"])
        .where("id", "=", contratoId)
        .where("deletado_em", "is", null)
        .executeTakeFirst();
      if (!contrato) {
        throw new DominioErro("NAO_ENCONTRADO", "Contrato vinculado à despesa não encontrado");
      }
      if (contrato.imovel_id !== imovelId) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Contrato vinculado não pertence ao imóvel informado",
        );
      }
    }
  }

  private async anexarRecobrancaSeHouverCobranca(
    tx: Transaction<BancoDados>,
    despesa: Selectable<DespesasTabela>,
    usuarioId: number | null,
  ): Promise<void> {
    if (!despesa.recobrar || despesa.contrato_id === null) {
      return;
    }

    const cobranca = await tx
      .selectFrom("cobrancas")
      .selectAll()
      .where("contrato_id", "=", despesa.contrato_id)
      .where("competencia", "=", despesa.competencia)
      .forUpdate()
      .executeTakeFirst();

    if (!cobranca) {
      return;
    }

    if (cobranca.status === "paga" || cobranca.status === "cancelada") {
      throw new DominioErro(
        "REGRA_NEGOCIO",
        `Não é possível recobrar despesa na competência ${despesa.competencia}: cobrança já está ${cobranca.status}`,
      );
    }

    await tx
      .insertInto("cobranca_itens")
      .values({
        cobranca_id: cobranca.id,
        tipo: "recobranca_despesa",
        descricao: `Recobrança: ${despesa.descricao}`,
        valor_centavos: despesa.valor_centavos.toString(),
        repassavel: false,
        recobrado_de_despesa_id: despesa.id,
        criado_por: usuarioId,
      })
      .execute();

    const novoNominal = BigInt(cobranca.valor_nominal_centavos) + BigInt(despesa.valor_centavos);
    await tx
      .updateTable("cobrancas")
      .set({ valor_nominal_centavos: novoNominal.toString() })
      .where("id", "=", cobranca.id)
      .execute();
  }

  private async criarInterna(
    tx: Transaction<BancoDados>,
    dados: CriarDespesaInput & { recorrencia_id?: number | null },
    ator: AtorAuditoria,
    opcoes: { anexarCobranca?: boolean } = {},
  ): Promise<DespesaDto> {
    const competencia = dados.competencia ?? extrairCompetencia(dados.vencimento);

    const duplicada = await tx
      .selectFrom("despesas")
      .select("id")
      .where("imovel_id", "=", dados.imovel_id)
      .where("categoria", "=", dados.categoria)
      .where("competencia", "=", competencia)
      .where("valor_centavos", "=", BigInt(dados.valor_centavos))
      .where("status", "<>", "cancelada")
      .orderBy("id", "asc")
      .limit(1)
      .executeTakeFirst();

    const codigo = await gerarProximoCodigo(tx, "DP");

    const inserida = await tx
      .insertInto("despesas")
      .values({
        codigo,
        imovel_id: dados.imovel_id,
        contrato_id: dados.contrato_id ?? null,
        categoria: dados.categoria,
        descricao: dados.descricao,
        valor_centavos: dados.valor_centavos,
        vencimento: dados.vencimento,
        competencia,
        favorecido: dados.favorecido,
        favorecido_id: dados.favorecido_id ?? null,
        recobrar: dados.recobrar,
        recorrencia_id: dados.recorrencia_id ?? null,
        status: "aberta",
        observacoes: dados.observacoes ?? null,
        criado_por: ator.usuarioId ?? null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    if (opcoes.anexarCobranca !== false) {
      await this.anexarRecobrancaSeHouverCobranca(tx, inserida, ator.usuarioId ?? null);
    }

    await this.auditoria.registrar(tx, {
      usuarioId: ator.usuarioId,
      ip: ator.ip,
      acao: "criar",
      entidade: "despesa",
      entidadeId: inserida.id,
      depois: {
        codigo: inserida.codigo,
        imovel_id: inserida.imovel_id,
        categoria: inserida.categoria,
        competencia: inserida.competencia,
        valor_centavos: inserida.valor_centavos.toString(),
        recobrar: inserida.recobrar,
      },
    });

    return mapearDespesa(inserida, duplicada?.id ?? null);
  }

  async criarNaTransacao(
    tx: Transaction<BancoDados>,
    dados: CriarDespesaInput,
    ator: AtorAuditoria = {},
    opcoes: { anexarCobranca?: boolean } = {},
  ): Promise<DespesaDto> {
    await this.validarImovelEContrato(tx, dados.imovel_id, dados.contrato_id);
    return this.criarInterna(tx, dados, ator, opcoes);
  }

  async criar(dados: CriarDespesaInput, ator: AtorAuditoria): Promise<DespesaDto> {
    return this.db.transaction().execute((tx) => this.criarNaTransacao(tx, dados, ator));
  }

  async gerarRecorrentes(
    dados: CriarDespesasRecorrentesInput,
    ator: AtorAuditoria,
  ): Promise<{ recorrencia_id: number; geradas: DespesaDto[] }> {
    return this.db.transaction().execute(async (tx) => {
      await this.validarImovelEContrato(tx, dados.imovel_id, dados.contrato_id);

      const geradas: DespesaDto[] = [];
      let recorrenciaId: number | null = null;

      for (let i = 0; i < dados.quantidade_meses; i++) {
        const comp = somarMesesCompetencia(dados.competencia_inicio, i);
        const vencimento = calcularDataVencimentoBase(comp, dados.dia_vencimento);

        const criada = await this.criarInterna(
          tx,
          {
            imovel_id: dados.imovel_id,
            contrato_id: dados.contrato_id ?? null,
            categoria: dados.categoria,
            descricao: `${dados.descricao} (${i + 1}/${dados.quantidade_meses})`,
            valor_centavos: dados.valor_centavos,
            vencimento,
            competencia: comp,
            favorecido: dados.favorecido,
            favorecido_id: dados.favorecido_id ?? null,
            recobrar: dados.recobrar,
            observacoes: dados.observacoes,
            recorrencia_id: recorrenciaId,
          },
          ator,
        );

        if (recorrenciaId === null) {
          recorrenciaId = criada.id;
          await tx
            .updateTable("despesas")
            .set({ recorrencia_id: recorrenciaId })
            .where("id", "=", criada.id)
            .execute();
          criada.recorrencia_id = recorrenciaId;
        }

        geradas.push(criada);
      }

      return { recorrencia_id: recorrenciaId ?? 0, geradas };
    });
  }

  async listar(filtros: FiltroDespesasInput): Promise<{
    dados: DespesaDto[];
    pagina: number;
    limite: number;
    total: number;
  }> {
    const aplicar = <T extends ReturnType<typeof this.db.selectFrom<"despesas">>>(qb: T) => {
      let q = qb;
      if (filtros.imovelId !== undefined) {
        q = q.where("imovel_id", "=", filtros.imovelId) as T;
      }
      if (filtros.contratoId !== undefined) {
        q = q.where("contrato_id", "=", filtros.contratoId) as T;
      }
      if (filtros.competencia) {
        q = q.where("competencia", "=", filtros.competencia) as T;
      }
      if (filtros.status) {
        q = q.where("status", "=", filtros.status) as T;
      }
      if (filtros.categoria) {
        q = q.where("categoria", "=", filtros.categoria) as T;
      }
      return q;
    };

    const [contagem, rows] = await Promise.all([
      aplicar(this.db.selectFrom("despesas"))
        .select(sql<number>`count(*)::int`.as("total"))
        .executeTakeFirst(),
      aplicar(this.db.selectFrom("despesas"))
        .selectAll()
        .orderBy("vencimento", "desc")
        .orderBy("id", "desc")
        .limit(filtros.limite)
        .offset((filtros.pagina - 1) * filtros.limite)
        .execute(),
    ]);

    return {
      dados: rows.map((r) => mapearDespesa(r)),
      pagina: filtros.pagina,
      limite: filtros.limite,
      total: contagem?.total ?? 0,
    };
  }

  async pagar(id: number, dados: PagarDespesaInput, ator: AtorAuditoria): Promise<DespesaDto> {
    return this.db.transaction().execute(async (tx) => {
      const despesa = await tx
        .selectFrom("despesas")
        .selectAll()
        .where("id", "=", id)
        .forUpdate()
        .executeTakeFirst();

      if (!despesa) {
        throw new DominioErro("NAO_ENCONTRADO", "Despesa não encontrada");
      }
      if (despesa.status !== "aberta") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Apenas despesas abertas podem ser pagas (atual: ${despesa.status})`,
        );
      }

      const dataPagamento = dados.data_pagamento ?? dataHojeSaoPaulo(this.relogio.agora());

      const atualizada = await tx
        .updateTable("despesas")
        .set({
          status: "paga",
          paga_em: dataPagamento,
          observacoes: dados.observacoes ?? despesa.observacoes,
        })
        .where("id", "=", id)
        .returningAll()
        .executeTakeFirstOrThrow();

      await this.razaoService.registrar(tx, {
        data: dataPagamento,
        competencia: despesa.competencia,
        tipo: "despesa_imovel",
        categoria: despesa.categoria,
        valor_centavos: -BigInt(despesa.valor_centavos),
        referencia_tipo: "despesa",
        referencia_id: BigInt(despesa.id),
        descricao: `${despesa.codigo} — ${despesa.descricao}`,
      });

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId,
        ip: ator.ip,
        acao: "alterar",
        entidade: "despesa",
        entidadeId: despesa.id,
        antes: { status: despesa.status },
        depois: { status: "paga", paga_em: dataPagamento },
      });

      return mapearDespesa(atualizada);
    });
  }

  async cancelar(id: number, motivo: string, ator: AtorAuditoria): Promise<DespesaDto> {
    return this.db.transaction().execute(async (tx) => {
      const despesa = await tx
        .selectFrom("despesas")
        .selectAll()
        .where("id", "=", id)
        .forUpdate()
        .executeTakeFirst();

      if (!despesa) {
        throw new DominioErro("NAO_ENCONTRADO", "Despesa não encontrada");
      }
      if (despesa.status !== "aberta") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Apenas despesas abertas podem ser canceladas (atual: ${despesa.status})`,
        );
      }

      const itemRecobrado = await tx
        .selectFrom("cobranca_itens")
        .select(["id", "cobranca_id", "valor_centavos"])
        .where("recobrado_de_despesa_id", "=", id)
        .executeTakeFirst();

      if (itemRecobrado) {
        const cob = await tx
          .selectFrom("cobrancas")
          .selectAll()
          .where("id", "=", itemRecobrado.cobranca_id)
          .forUpdate()
          .executeTakeFirstOrThrow();

        if (cob.status === "paga") {
          throw new DominioErro(
            "REGRA_NEGOCIO",
            "Não é possível cancelar despesa cuja recobrança já foi paga na cobrança",
          );
        }

        await tx.deleteFrom("cobranca_itens").where("id", "=", itemRecobrado.id).execute();
        const novoNominal =
          BigInt(cob.valor_nominal_centavos) - BigInt(itemRecobrado.valor_centavos);
        await tx
          .updateTable("cobrancas")
          .set({ valor_nominal_centavos: (novoNominal > 0n ? novoNominal : 0n).toString() })
          .where("id", "=", cob.id)
          .execute();
      }

      const atualizada = await tx
        .updateTable("despesas")
        .set({
          status: "cancelada",
          motivo_cancelamento: motivo,
        })
        .where("id", "=", id)
        .returningAll()
        .executeTakeFirstOrThrow();

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId,
        ip: ator.ip,
        acao: "alterar",
        entidade: "despesa",
        entidadeId: despesa.id,
        antes: { status: despesa.status },
        depois: { status: "cancelada", motivo_cancelamento: motivo },
      });

      return mapearDespesa(atualizada);
    });
  }
}
