import { Inject, Injectable } from "@nestjs/common";
import {
  DominioErro,
  dataHojeSaoPaulo,
  type FiltroRepassesInput,
  type TransferirRepasseInput,
} from "@pinciara/shared";
import type { Selectable } from "kysely";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BaixasTabela, BancoDados, CobrancasTabela } from "../../../db/types.js";
import { type AtorAuditoria, AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { executarTransacaoComRetry } from "../../shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import { FeriadosService } from "../feriados/feriados.service.js";
import { IrrfService } from "../irrf/irrf.service.js";
import { RazaoService } from "../razao/razao.service.js";
import { calcularDistribuicaoRepasse } from "./regra-base.js";

export interface RepasseDto {
  id: number;
  cobranca_id: number;
  baixa_id: number;
  proprietario_pessoa_id: number;
  proprietario_nome?: string;
  proprietario_tipo_pessoa?: string;
  competencia?: string;
  contrato_codigo?: string;
  cota_pb: number;
  base_centavos: string;
  taxa_administracao_centavos: string;
  irrf_centavos: string;
  valor_liquido_centavos: string;
  status: string;
  previsto_para: string;
  autorizado_em: string | null;
  autorizado_por: number | null;
  transferido_em: string | null;
  transferido_por: number | null;
  observacoes: string | null;
  versao: number;
  criado_em: string;
  atualizado_em: string;
}

@Injectable()
export class RepassesService {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados>,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
    @Inject(FeriadosService) private readonly feriados: FeriadosService,
    @Inject(IrrfService) private readonly irrf: IrrfService,
    @Inject(RazaoService) private readonly razaoService: RazaoService,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  async gerarPrevistosNaBaixa(
    tx: Transaction<BancoDados>,
    params: {
      cobranca: Selectable<CobrancasTabela>;
      baixa: Selectable<BaixasTabela>;
      ator: AtorAuditoria;
    },
  ): Promise<RepasseDto[]> {
    const { cobranca, baixa, ator } = params;

    const contrato = await tx
      .selectFrom("contratos")
      .select(["id", "imovel_id", "taxa_adm_pb"])
      .where("id", "=", cobranca.contrato_id)
      .executeTakeFirstOrThrow();

    const proprietarios = await tx
      .selectFrom("imovel_proprietarios as ip")
      .innerJoin("pessoas as p", "p.id", "ip.pessoa_id")
      .select(["ip.pessoa_id", "ip.cota_pb", "p.tipo_pessoa"])
      .where("ip.imovel_id", "=", contrato.imovel_id)
      .orderBy("ip.pessoa_id", "asc")
      .execute();

    if (proprietarios.length === 0) {
      throw new DominioErro("REGRA_NEGOCIO", "Imóvel sem proprietários vinculados para repasse");
    }

    const itensRows = await tx
      .selectFrom("cobranca_itens")
      .select(["tipo", "valor_centavos", "repassavel"])
      .where("cobranca_id", "=", cobranca.id)
      .orderBy("id", "asc")
      .execute();

    const distribuicao = calcularDistribuicaoRepasse({
      itens: itensRows.map((i) => ({
        tipo: i.tipo,
        valor_centavos: BigInt(i.valor_centavos),
        repassavel: i.repassavel,
      })),
      multaCentavos: BigInt(baixa.multa_centavos),
      jurosCentavos: BigInt(baixa.juros_centavos),
      taxaAdmPb: contrato.taxa_adm_pb,
      proprietarios: proprietarios.map((p) => ({
        pessoa_id: p.pessoa_id,
        cota_pb: p.cota_pb,
      })),
    });

    const previstoPara = await this.feriados.somarDiasUteisDb(baixa.data_pagamento, 5, tx);
    const tipoPorPessoa = new Map(
      proprietarios.map((p) => [p.pessoa_id, p.tipo_pessoa as "PF" | "PJ"]),
    );

    const criados: RepasseDto[] = [];
    for (const parcela of distribuicao.parcelas) {
      const baseAposTaxa = parcela.baseCentavos - parcela.taxaAdministracaoCentavos;
      const tipoPessoa = tipoPorPessoa.get(parcela.pessoa_id) ?? "PF";
      const resIrrf = await this.irrf.calcularIrrf({
        baseCalculoCentavos: baseAposTaxa,
        tipoPessoa,
        dataPagamentoIso: baixa.data_pagamento,
        conn: tx,
      });

      const valorLiquido =
        baseAposTaxa > resIrrf.irrfCentavos ? baseAposTaxa - resIrrf.irrfCentavos : 0n;

      const inserido = await tx
        .insertInto("repasses")
        .values({
          cobranca_id: cobranca.id,
          baixa_id: baixa.id,
          proprietario_pessoa_id: parcela.pessoa_id,
          cota_pb: parcela.cota_pb,
          base_centavos: parcela.baseCentavos.toString(),
          taxa_administracao_centavos: parcela.taxaAdministracaoCentavos.toString(),
          irrf_centavos: resIrrf.irrfCentavos.toString(),
          valor_liquido_centavos: valorLiquido.toString(),
          status: "previsto",
          previsto_para: previstoPara,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId,
        ip: ator.ip,
        acao: "criar",
        entidade: "repasse",
        entidadeId: inserido.id,
        depois: {
          cobranca_id: cobranca.id,
          proprietario_pessoa_id: parcela.pessoa_id,
          base_centavos: inserido.base_centavos.toString(),
          taxa_administracao_centavos: inserido.taxa_administracao_centavos.toString(),
          irrf_centavos: inserido.irrf_centavos.toString(),
          valor_liquido_centavos: inserido.valor_liquido_centavos.toString(),
          previsto_para: previstoPara,
        },
      });

      criados.push({
        id: inserido.id,
        cobranca_id: inserido.cobranca_id,
        baixa_id: inserido.baixa_id,
        proprietario_pessoa_id: inserido.proprietario_pessoa_id,
        cota_pb: inserido.cota_pb,
        base_centavos: inserido.base_centavos.toString(),
        taxa_administracao_centavos: inserido.taxa_administracao_centavos.toString(),
        irrf_centavos: inserido.irrf_centavos.toString(),
        valor_liquido_centavos: inserido.valor_liquido_centavos.toString(),
        status: inserido.status,
        previsto_para: inserido.previsto_para,
        autorizado_em: null,
        autorizado_por: null,
        transferido_em: null,
        transferido_por: null,
        observacoes: inserido.observacoes,
        versao: inserido.versao,
        criado_em: inserido.criado_em.toISOString(),
        atualizado_em: inserido.atualizado_em.toISOString(),
      });
    }

    return criados;
  }

  async listar(filtros: FiltroRepassesInput): Promise<{
    dados: RepasseDto[];
    pagina: number;
    limite: number;
    total: number;
  }> {
    const aplicar = <T extends ReturnType<typeof this.db.selectFrom<"repasses as r">>>(qb: T) => {
      let q = qb
        .innerJoin("cobrancas as cb", "cb.id", "r.cobranca_id")
        .innerJoin("contratos as c", "c.id", "cb.contrato_id")
        .innerJoin("pessoas as p", "p.id", "r.proprietario_pessoa_id");
      if (filtros.competencia) {
        q = q.where("cb.competencia", "=", filtros.competencia);
      }
      if (filtros.status) {
        q = q.where("r.status", "=", filtros.status);
      }
      if (filtros.proprietarioId !== undefined) {
        q = q.where("r.proprietario_pessoa_id", "=", filtros.proprietarioId);
      }
      if (filtros.cobrancaId !== undefined) {
        q = q.where("r.cobranca_id", "=", filtros.cobrancaId);
      }
      return q;
    };

    const [contagem, linhas] = await Promise.all([
      aplicar(this.db.selectFrom("repasses as r"))
        .select(sql<number>`count(*)::int`.as("total"))
        .executeTakeFirst(),
      aplicar(this.db.selectFrom("repasses as r"))
        .select([
          "r.id",
          "r.cobranca_id",
          "r.baixa_id",
          "r.proprietario_pessoa_id",
          "r.cota_pb",
          "r.base_centavos",
          "r.taxa_administracao_centavos",
          "r.irrf_centavos",
          "r.valor_liquido_centavos",
          "r.status",
          "r.previsto_para",
          "r.autorizado_em",
          "r.autorizado_por",
          "r.transferido_em",
          "r.transferido_por",
          "r.observacoes",
          "r.versao",
          "r.criado_em",
          "r.atualizado_em",
          "p.nome as proprietario_nome",
          "p.tipo_pessoa as proprietario_tipo_pessoa",
          "cb.competencia",
          "c.codigo as contrato_codigo",
        ])
        .orderBy("r.previsto_para", "desc")
        .orderBy("r.id", "desc")
        .limit(filtros.limite)
        .offset((filtros.pagina - 1) * filtros.limite)
        .execute(),
    ]);

    return {
      dados: linhas.map((r) => ({
        id: r.id,
        cobranca_id: r.cobranca_id,
        baixa_id: r.baixa_id,
        proprietario_pessoa_id: r.proprietario_pessoa_id,
        proprietario_nome: r.proprietario_nome,
        proprietario_tipo_pessoa: r.proprietario_tipo_pessoa,
        competencia: r.competencia,
        contrato_codigo: r.contrato_codigo,
        cota_pb: r.cota_pb,
        base_centavos: r.base_centavos.toString(),
        taxa_administracao_centavos: r.taxa_administracao_centavos.toString(),
        irrf_centavos: r.irrf_centavos.toString(),
        valor_liquido_centavos: r.valor_liquido_centavos.toString(),
        status: r.status,
        previsto_para: r.previsto_para,
        autorizado_em: r.autorizado_em ? r.autorizado_em.toISOString() : null,
        autorizado_por: r.autorizado_por,
        transferido_em: r.transferido_em ? r.transferido_em.toISOString() : null,
        transferido_por: r.transferido_por,
        observacoes: r.observacoes,
        versao: r.versao,
        criado_em: r.criado_em.toISOString(),
        atualizado_em: r.atualizado_em.toISOString(),
      })),
      pagina: filtros.pagina,
      limite: filtros.limite,
      total: contagem?.total ?? 0,
    };
  }

  async autorizar(id: number, ator: AtorAuditoria): Promise<RepasseDto> {
    return this.db.transaction().execute(async (tx) => {
      const repasse = await tx
        .selectFrom("repasses")
        .selectAll()
        .where("id", "=", id)
        .forUpdate()
        .executeTakeFirst();

      if (!repasse) {
        throw new DominioErro("NAO_ENCONTRADO", "Repasse não encontrado");
      }

      if (repasse.status !== "previsto") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Apenas repasses previstos podem ser autorizados (atual: ${repasse.status})`,
        );
      }

      const agora = this.relogio.agora();
      const atualizado = await tx
        .updateTable("repasses")
        .set({
          status: "autorizado",
          autorizado_em: agora,
          autorizado_por: ator.usuarioId ?? null,
        })
        .where("id", "=", id)
        .returningAll()
        .executeTakeFirstOrThrow();

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId,
        ip: ator.ip,
        acao: "alterar",
        entidade: "repasse",
        entidadeId: id,
        antes: { status: repasse.status },
        depois: { status: "autorizado" },
      });

      return {
        id: atualizado.id,
        cobranca_id: atualizado.cobranca_id,
        baixa_id: atualizado.baixa_id,
        proprietario_pessoa_id: atualizado.proprietario_pessoa_id,
        cota_pb: atualizado.cota_pb,
        base_centavos: atualizado.base_centavos.toString(),
        taxa_administracao_centavos: atualizado.taxa_administracao_centavos.toString(),
        irrf_centavos: atualizado.irrf_centavos.toString(),
        valor_liquido_centavos: atualizado.valor_liquido_centavos.toString(),
        status: atualizado.status,
        previsto_para: atualizado.previsto_para,
        autorizado_em: atualizado.autorizado_em ? atualizado.autorizado_em.toISOString() : null,
        autorizado_por: atualizado.autorizado_por,
        transferido_em: atualizado.transferido_em ? atualizado.transferido_em.toISOString() : null,
        transferido_por: atualizado.transferido_por,
        observacoes: atualizado.observacoes,
        versao: atualizado.versao,
        criado_em: atualizado.criado_em.toISOString(),
        atualizado_em: atualizado.atualizado_em.toISOString(),
      };
    });
  }

  async transferir(
    id: number,
    dados: TransferirRepasseInput,
    ator: AtorAuditoria,
  ): Promise<RepasseDto> {
    return executarTransacaoComRetry(this.db, async (tx) => {
      const repasse = await tx
        .selectFrom("repasses")
        .selectAll()
        .where("id", "=", id)
        .forUpdate()
        .executeTakeFirst();

      if (!repasse) {
        throw new DominioErro("NAO_ENCONTRADO", "Repasse não encontrado");
      }

      if (repasse.status !== "autorizado") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Apenas repasses autorizados podem ser transferidos (atual: ${repasse.status})`,
        );
      }

      const cobranca = await tx
        .selectFrom("cobrancas")
        .select(["id", "competencia"])
        .where("id", "=", repasse.cobranca_id)
        .executeTakeFirstOrThrow();

      const agora = this.relogio.agora();
      const dataTransferencia = dados.data_transferencia ?? dataHojeSaoPaulo(agora);

      const atualizado = await tx
        .updateTable("repasses")
        .set({
          status: "transferido",
          transferido_em: agora,
          transferido_por: ator.usuarioId ?? null,
          observacoes: dados.observacoes ?? repasse.observacoes,
        })
        .where("id", "=", id)
        .returningAll()
        .executeTakeFirstOrThrow();

      const valorLiquido = BigInt(repasse.valor_liquido_centavos);
      if (valorLiquido > 0n) {
        await this.razaoService.registrar(tx, {
          data: dataTransferencia,
          competencia: cobranca.competencia,
          tipo: "repasse_proprietario",
          categoria: "repasse",
          valor_centavos: -valorLiquido,
          referencia_tipo: "repasse",
          referencia_id: BigInt(repasse.id),
          descricao: `Repasse #${repasse.id} cobrança #${cobranca.id} (${cobranca.competencia})`,
        });
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId,
        ip: ator.ip,
        acao: "alterar",
        entidade: "repasse",
        entidadeId: id,
        antes: { status: repasse.status },
        depois: {
          status: "transferido",
          data_transferencia: dataTransferencia,
          valor_liquido_centavos: valorLiquido.toString(),
        },
      });

      return {
        id: atualizado.id,
        cobranca_id: atualizado.cobranca_id,
        baixa_id: atualizado.baixa_id,
        proprietario_pessoa_id: atualizado.proprietario_pessoa_id,
        cota_pb: atualizado.cota_pb,
        base_centavos: atualizado.base_centavos.toString(),
        taxa_administracao_centavos: atualizado.taxa_administracao_centavos.toString(),
        irrf_centavos: atualizado.irrf_centavos.toString(),
        valor_liquido_centavos: atualizado.valor_liquido_centavos.toString(),
        status: atualizado.status,
        previsto_para: atualizado.previsto_para,
        autorizado_em: atualizado.autorizado_em ? atualizado.autorizado_em.toISOString() : null,
        autorizado_por: atualizado.autorizado_por,
        transferido_em: atualizado.transferido_em ? atualizado.transferido_em.toISOString() : null,
        transferido_por: atualizado.transferido_por,
        observacoes: atualizado.observacoes,
        versao: atualizado.versao,
        criado_em: atualizado.criado_em.toISOString(),
        atualizado_em: atualizado.atualizado_em.toISOString(),
      };
    });
  }
}
