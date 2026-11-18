import { Inject, Injectable } from "@nestjs/common";
import {
  type AprovarOrcamentoManutencaoInput,
  type AtualizarManutencaoInput,
  type ConcluirManutencaoInput,
  type CriarManutencaoInput,
  type CriarOrcamentoManutencaoInput,
  DominioErro,
  dataHojeSaoPaulo,
  extrairCompetencia,
  type FiltroManutencoesInput,
} from "@pinciara/shared";
import type { Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import type { AtorComercial } from "../../comercial/lead.policy.js";
import { CobrancasService } from "../../financeiro/cobrancas/cobrancas.service.js";
import { DespesasService } from "../../financeiro/despesas/despesas.service.js";
import { type AtorAuditoria, AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { PermissoesService } from "../../nucleo/perfis/permissoes.service.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import { gerarProximoCodigo } from "../../shared-kernel/sequencias.js";
import { marcarComoDeletado } from "../../shared-kernel/soft-delete.js";
import { type ManutencaoDto, ManutencoesRepository } from "./manutencoes.repository.js";

export const TETO_PADRAO_MANUTENCAO_CENTAVOS = 50000n;
const SEIS_MESES_MS = 180 * 24 * 60 * 60 * 1000;

@Injectable()
export class ManutencoesService {
  constructor(
    @Inject(ManutencoesRepository) private readonly repo: ManutencoesRepository,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
    @Inject(DespesasService) private readonly despesas: DespesasService,
    @Inject(CobrancasService) private readonly cobrancas: CobrancasService,
    @Inject(PermissoesService) private readonly permissoes: PermissoesService,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
  ) {}

  async listar(filtros: FiltroManutencoesInput) {
    return this.repo.listar(filtros);
  }

  async buscarPorId(id: number): Promise<ManutencaoDto> {
    const m = await this.repo.buscarPorId(id);
    if (!m) {
      throw new DominioErro("NAO_ENCONTRADO", "Manutenção não encontrada");
    }
    return m;
  }

  private async validarContratoDoImovel(
    tx: Transaction<BancoDados>,
    contratoId: number | null | undefined,
    imovelId: number,
  ): Promise<void> {
    if (!contratoId) {
      return;
    }
    const ct = await tx
      .selectFrom("contratos")
      .select(["id", "imovel_id"])
      .where("id", "=", contratoId)
      .where("deletado_em", "is", null)
      .executeTakeFirst();
    if (!ct) {
      throw new DominioErro("NAO_ENCONTRADO", "Contrato não encontrado");
    }
    if (ct.imovel_id !== imovelId) {
      throw new DominioErro("REGRA_NEGOCIO", "Contrato informado pertence a outro imóvel");
    }
  }

  private async validarPessoaPrestadorOuFornecedor(
    tx: Transaction<BancoDados>,
    pessoaId: number,
  ): Promise<{ id: number; nome: string }> {
    const row = await tx
      .selectFrom("pessoas as p")
      .select(["p.id", "p.nome"])
      .where("p.id", "=", pessoaId)
      .where("p.deletado_em", "is", null)
      .where("p.pendente", "=", false)
      .executeTakeFirst();
    if (!row) {
      throw new DominioErro("NAO_ENCONTRADO", "Fornecedor/prestador não encontrado ou pendente");
    }
    return row;
  }

  async criar(dados: CriarManutencaoInput, ator: AtorComercial = {}): Promise<ManutencaoDto> {
    const db = this.repo.exigirBanco();
    const tetoCentavos = dados.teto_aplicado_centavos
      ? BigInt(dados.teto_aplicado_centavos)
      : TETO_PADRAO_MANUTENCAO_CENTAVOS;

    if (
      tetoCentavos !== TETO_PADRAO_MANUTENCAO_CENTAVOS &&
      ator.perfil &&
      ator.perfil !== "gestor"
    ) {
      const podeGerenciar = await this.permissoes.temPermissao(
        ator.perfil,
        "operacoes",
        "gerenciar",
      );
      if (!podeGerenciar) {
        throw new DominioErro(
          "SEM_PERMISSAO",
          "Alteração do teto de manutenção requer permissão de gestor/gerência",
        );
      }
    }

    const prestadorId = dados.prestador_id ?? dados.fornecedor_pessoa_id ?? null;
    const agora = this.relogio.agora();
    const limiteSeisMeses = new Date(agora.getTime() - SEIS_MESES_MS);

    return db.transaction().execute(async (tx) => {
      const imovel = await tx
        .selectFrom("imoveis")
        .select("id")
        .where("id", "=", dados.imovel_id)
        .where("deletado_em", "is", null)
        .executeTakeFirst();
      if (!imovel) {
        throw new DominioErro("NAO_ENCONTRADO", "Imóvel não encontrado");
      }

      await this.validarContratoDoImovel(tx, dados.contrato_id, dados.imovel_id);
      if (prestadorId) {
        await this.validarPessoaPrestadorOuFornecedor(tx, prestadorId);
      }

      const anteriores = await this.repo.contarRecentesMesmaCategoria(
        dados.imovel_id,
        dados.categoria,
        limiteSeisMeses,
        tx,
      );
      const recorrente = anteriores >= 2;
      const codigo = await gerarProximoCodigo(tx, "MA");

      const inserida = await tx
        .insertInto("manutencoes")
        .values({
          codigo,
          imovel_id: dados.imovel_id,
          contrato_id: dados.contrato_id ?? null,
          categoria: dados.categoria,
          descricao: dados.descricao,
          prioridade: dados.prioridade,
          responsavel_custo: dados.responsavel_custo,
          estado: "aberta",
          teto_aplicado_centavos: tetoCentavos,
          prestador_id: prestadorId,
          despesa_id: null,
          cobranca_id: null,
          recorrente,
          observacoes: dados.observacoes ?? null,
          criado_por: ator.usuarioId ?? null,
          deletado_em: null,
          criado_em: agora,
          atualizado_em: agora,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      const ficha = await this.repo.buscarPorId(inserida.id, tx);
      if (!ficha) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao carregar manutenção criada");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "manutencao",
        entidadeId: String(ficha.id),
        depois: {
          codigo: ficha.codigo,
          imovel_id: ficha.imovel_id,
          recorrente: ficha.recorrente,
        },
      });

      return ficha;
    });
  }

  async atualizar(
    id: number,
    dados: AtualizarManutencaoInput,
    ator: AtorAuditoria = {},
  ): Promise<ManutencaoDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await tx
        .selectFrom("manutencoes")
        .selectAll()
        .where("id", "=", id)
        .where("deletado_em", "is", null)
        .forUpdate()
        .executeTakeFirst();

      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Manutenção não encontrada");
      }
      if (atual.versao !== dados.versao) {
        throw new DominioErro("CONFLITO_VERSAO", "Manutenção alterada por outro usuário");
      }
      if (atual.estado === "concluida" || atual.estado === "cancelada") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Não é possível editar manutenção no estado "${atual.estado}"`,
        );
      }
      if (dados.contrato_id !== undefined) {
        await this.validarContratoDoImovel(tx, dados.contrato_id, atual.imovel_id);
      }

      const res = await tx
        .updateTable("manutencoes")
        .set({
          ...(dados.categoria !== undefined ? { categoria: dados.categoria } : {}),
          ...(dados.descricao !== undefined ? { descricao: dados.descricao } : {}),
          ...(dados.prioridade !== undefined ? { prioridade: dados.prioridade } : {}),
          ...(dados.responsavel_custo !== undefined
            ? { responsavel_custo: dados.responsavel_custo }
            : {}),
          ...(dados.contrato_id !== undefined ? { contrato_id: dados.contrato_id } : {}),
          ...(dados.observacoes !== undefined ? { observacoes: dados.observacoes } : {}),
          atualizado_em: new Date(),
        })
        .where("id", "=", id)
        .where("versao", "=", dados.versao)
        .returning("id")
        .executeTakeFirst();

      if (!res) {
        throw new DominioErro("CONFLITO_VERSAO", "Manutenção alterada por outro usuário");
      }

      const ficha = await this.repo.buscarPorId(id, tx);
      if (!ficha) {
        throw new DominioErro("NAO_ENCONTRADO", "Manutenção não encontrada");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "manutencao",
        entidadeId: String(id),
        antes: { versao: atual.versao },
        depois: { versao: ficha.versao },
      });

      return ficha;
    });
  }

  async remover(id: number, ator: AtorAuditoria = {}): Promise<void> {
    const db = this.repo.exigirBanco();
    await db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Manutenção não encontrada");
      }
      if (atual.estado === "concluida" || atual.despesa_id !== null) {
        throw new DominioErro("DEPENDENCIA", "Manutenção concluída com despesa vinculada", {
          detalhes: { dependencias: ["Despesa gerada pela manutenção"] },
        });
      }
      await marcarComoDeletado(tx, "manutencoes", id);
      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "apagar",
        entidade: "manutencao",
        entidadeId: String(id),
        antes: { codigo: atual.codigo },
      });
    });
  }

  async adicionarOrcamento(
    id: number,
    dados: CriarOrcamentoManutencaoInput,
    ator: AtorAuditoria = {},
  ): Promise<ManutencaoDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const manut = await tx
        .selectFrom("manutencoes")
        .selectAll()
        .where("id", "=", id)
        .where("deletado_em", "is", null)
        .forUpdate()
        .executeTakeFirst();

      if (!manut) {
        throw new DominioErro("NAO_ENCONTRADO", "Manutenção não encontrada");
      }
      if (manut.estado !== "aberta" && manut.estado !== "aguardando_aprovacao") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Não é possível adicionar orçamento no estado "${manut.estado}"`,
        );
      }

      const jaAprovado = await tx
        .selectFrom("manutencao_orcamentos")
        .select("id")
        .where("manutencao_id", "=", id)
        .where("aprovado", "=", true)
        .executeTakeFirst();

      if (jaAprovado) {
        throw new DominioErro("REGRA_NEGOCIO", "Manutenção já possui orçamento aprovado");
      }

      await this.validarPessoaPrestadorOuFornecedor(tx, dados.fornecedor_pessoa_id);

      const valorCentavos = BigInt(dados.valor_centavos);
      const teto = BigInt(manut.teto_aplicado_centavos);
      const aprovaAutomatico = valorCentavos <= teto;

      await tx
        .insertInto("manutencao_orcamentos")
        .values({
          manutencao_id: id,
          fornecedor_pessoa_id: dados.fornecedor_pessoa_id,
          valor_centavos: valorCentavos,
          descricao: dados.descricao,
          aprovado: aprovaAutomatico,
          aprovado_por: aprovaAutomatico ? "sistema" : null,
          justificativa: null,
          aprovado_em: aprovaAutomatico ? agora : null,
          criado_por: ator.usuarioId ?? null,
        })
        .execute();

      await tx
        .updateTable("manutencoes")
        .set({
          estado: aprovaAutomatico ? "aprovada" : "aguardando_aprovacao",
          ...(aprovaAutomatico ? { prestador_id: dados.fornecedor_pessoa_id } : {}),
          atualizado_em: agora,
        })
        .where("id", "=", id)
        .execute();

      const ficha = await this.repo.buscarPorId(id, tx);
      if (!ficha) {
        throw new DominioErro("NAO_ENCONTRADO", "Manutenção não encontrada");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "manutencao",
        entidadeId: String(id),
        depois: {
          estado: ficha.estado,
          orcamento_centavos: dados.valor_centavos,
          aprovacao_automatica: aprovaAutomatico,
        },
      });

      return ficha;
    });
  }

  async aprovarPeloProprietario(
    id: number,
    dados: AprovarOrcamentoManutencaoInput,
    ator: AtorAuditoria = {},
  ): Promise<ManutencaoDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const manut = await tx
        .selectFrom("manutencoes")
        .selectAll()
        .where("id", "=", id)
        .where("deletado_em", "is", null)
        .forUpdate()
        .executeTakeFirst();

      if (!manut) {
        throw new DominioErro("NAO_ENCONTRADO", "Manutenção não encontrada");
      }
      if (manut.estado !== "aguardando_aprovacao") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Manutenção não está aguardando aprovação de orçamento",
        );
      }

      let qOrc = tx
        .selectFrom("manutencao_orcamentos")
        .selectAll()
        .where("manutencao_id", "=", id)
        .where("aprovado", "=", false);

      if (dados.orcamento_id) {
        qOrc = qOrc.where("id", "=", dados.orcamento_id);
      }

      const orc = await qOrc.orderBy("id", "desc").limit(1).executeTakeFirst();
      if (!orc) {
        throw new DominioErro("NAO_ENCONTRADO", "Orçamento pendente não encontrado");
      }

      await tx
        .updateTable("manutencao_orcamentos")
        .set({
          aprovado: true,
          aprovado_por: "proprietario",
          justificativa: dados.justificativa,
          aprovado_em: agora,
        })
        .where("id", "=", orc.id)
        .execute();

      await tx
        .updateTable("manutencoes")
        .set({
          estado: "aprovada",
          prestador_id: orc.fornecedor_pessoa_id,
          atualizado_em: agora,
        })
        .where("id", "=", id)
        .execute();

      const ficha = await this.repo.buscarPorId(id, tx);
      if (!ficha) {
        throw new DominioErro("NAO_ENCONTRADO", "Manutenção não encontrada");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "manutencao",
        entidadeId: String(id),
        antes: { estado: manut.estado },
        depois: { estado: ficha.estado, aprovado_por: "proprietario", orcamento_id: orc.id },
      });

      return ficha;
    });
  }

  async iniciar(id: number, ator: AtorAuditoria = {}): Promise<ManutencaoDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const manut = await tx
        .selectFrom("manutencoes")
        .select(["id", "estado"])
        .where("id", "=", id)
        .where("deletado_em", "is", null)
        .forUpdate()
        .executeTakeFirst();

      if (!manut) {
        throw new DominioErro("NAO_ENCONTRADO", "Manutenção não encontrada");
      }
      if (manut.estado !== "aprovada") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Execução bloqueada: manutenção no estado "${manut.estado}" aguarda aprovação de orçamento`,
        );
      }

      await tx
        .updateTable("manutencoes")
        .set({ estado: "em_execucao", atualizado_em: agora })
        .where("id", "=", id)
        .execute();

      const ficha = await this.repo.buscarPorId(id, tx);
      if (!ficha) {
        throw new DominioErro("NAO_ENCONTRADO", "Manutenção não encontrada");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "manutencao",
        entidadeId: String(id),
        antes: { estado: manut.estado },
        depois: { estado: "em_execucao" },
      });

      return ficha;
    });
  }

  async concluir(
    id: number,
    dados: ConcluirManutencaoInput,
    ator: AtorAuditoria = {},
  ): Promise<ManutencaoDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();
    const vencimento = dados.vencimento_despesa ?? dataHojeSaoPaulo(agora);
    const competencia = extrairCompetencia(vencimento);

    return db.transaction().execute(async (tx) => {
      const manut = await tx
        .selectFrom("manutencoes")
        .selectAll()
        .where("id", "=", id)
        .where("deletado_em", "is", null)
        .forUpdate()
        .executeTakeFirst();

      if (!manut) {
        throw new DominioErro("NAO_ENCONTRADO", "Manutenção não encontrada");
      }
      if (manut.estado !== "em_execucao") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Manutenção deve estar "em_execucao" para ser concluída (estado atual: "${manut.estado}")`,
        );
      }

      const orcAprovado = await tx
        .selectFrom("manutencao_orcamentos as o")
        .innerJoin("pessoas as f", "f.id", "o.fornecedor_pessoa_id")
        .select(["o.id", "o.fornecedor_pessoa_id", "o.valor_centavos", "f.nome as fornecedor_nome"])
        .where("o.manutencao_id", "=", id)
        .where("o.aprovado", "=", true)
        .executeTakeFirst();

      if (!orcAprovado) {
        throw new DominioErro("REGRA_NEGOCIO", "Manutenção não possui orçamento aprovado");
      }

      const recobrar = manut.responsavel_custo === "inquilino";
      if (recobrar && !manut.contrato_id) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Manutenção com custo do inquilino exige contrato vinculado para gerar cobrança de reembolso",
        );
      }

      const despesa = await this.despesas.criarNaTransacao(
        tx,
        {
          imovel_id: manut.imovel_id,
          contrato_id: manut.contrato_id,
          categoria: "manutencao",
          descricao: `Manutenção ${manut.codigo}: ${manut.descricao}`,
          valor_centavos: String(orcAprovado.valor_centavos),
          vencimento,
          competencia,
          favorecido: orcAprovado.fornecedor_nome,
          favorecido_id: orcAprovado.fornecedor_pessoa_id,
          recobrar,
          observacoes: dados.observacoes ?? manut.observacoes ?? undefined,
        },
        ator,
        { anexarCobranca: false },
      );

      let cobrancaId: number | null = null;
      if (recobrar && manut.contrato_id) {
        cobrancaId = await this.cobrancas.garantirReembolsoManutencaoNaTransacao(
          tx,
          {
            contratoId: manut.contrato_id,
            competencia,
            despesaId: despesa.id,
            descricao: `Reembolso manutenção ${manut.codigo}: ${manut.descricao}`,
            valorCentavos: String(orcAprovado.valor_centavos),
          },
          ator,
        );
      }

      await tx
        .updateTable("manutencoes")
        .set({
          estado: "concluida",
          despesa_id: despesa.id,
          cobranca_id: cobrancaId,
          ...(dados.observacoes !== undefined ? { observacoes: dados.observacoes } : {}),
          atualizado_em: agora,
        })
        .where("id", "=", id)
        .execute();

      const ficha = await this.repo.buscarPorId(id, tx);
      if (!ficha) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao recarregar manutenção concluída");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "manutencao",
        entidadeId: String(id),
        antes: { estado: manut.estado },
        depois: { estado: "concluida", despesa_id: despesa.id, cobranca_id: cobrancaId },
      });

      return ficha;
    });
  }
}
