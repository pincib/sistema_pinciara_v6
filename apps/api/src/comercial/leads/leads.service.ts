import { Inject, Injectable } from "@nestjs/common";
import {
  type AlterarEtapaLeadInput,
  type AtualizarLeadInput,
  type CorrigirLeadInput,
  type CriarFollowUpLeadInput,
  type CriarLeadInput,
  CriarPessoaSchema,
  DominioErro,
  dataHojeSaoPaulo,
  type EtapaFunil,
  type FiltroLeadsInput,
  type MotivoPerdaLead,
  type PerderLeadInput,
  type PromoverLeadInput,
  type QueryWhatsappLeadInput,
  type ReativarLeadInput,
  type ReatribuirLeadInput,
  type RegistrarInteracaoLeadInput,
  type RegistrarWhatsappLeadInput,
  somarDias,
  type TipoRegistroLead,
} from "@pinciara/shared";
import type { Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { PessoasService } from "../../cadastros/pessoas/pessoas.service.js";
import { type AtorAuditoria, AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { CamposPersonalizadosService } from "../../nucleo/campos-personalizados/campos-personalizados.service.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import { gerarProximoCodigo } from "../../shared-kernel/sequencias.js";
import { marcarComoDeletado } from "../../shared-kernel/soft-delete.js";
import { validarTransicaoFunil } from "../funil.js";
import { type AtorComercial, LeadPolicy } from "../lead.policy.js";
import { ModelosMensagemService } from "../modelos-mensagem.service.js";
import { RodizioService } from "../rodizio.js";
import { HORAS_PRIMEIRO_CONTATO } from "../sla.js";
import { montarLinkWaMe, renderizarModeloMensagem } from "../whatsapp.js";
import {
  type LeadDto,
  LeadsRepository,
  normalizarImoveisComPrioridade,
} from "./leads.repository.js";

const MS_UMA_HORA = HORAS_PRIMEIRO_CONTATO * 60 * 60 * 1000;

@Injectable()
export class LeadsService {
  constructor(
    @Inject(LeadsRepository) private readonly repo: LeadsRepository,
    @Inject(CamposPersonalizadosService)
    private readonly camposService: CamposPersonalizadosService,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
    @Inject(PessoasService) private readonly pessoas: PessoasService,
    @Inject(RodizioService) private readonly rodizio: RodizioService,
    @Inject(ModelosMensagemService) private readonly modelos: ModelosMensagemService,
    @Inject(LeadPolicy) private readonly leadPolicy: LeadPolicy,
  ) {}

  async listar(filtros: FiltroLeadsInput) {
    return this.repo.listar(filtros);
  }

  async buscarPorId(id: number): Promise<LeadDto> {
    const lead = await this.repo.buscarPorId(id);
    if (!lead) {
      throw new DominioErro("NAO_ENCONTRADO", "Lead não encontrado");
    }
    return lead;
  }

  private async validarReferencias(
    tx: Transaction<BancoDados>,
    portalId: number | null | undefined,
    corretorId: number | null | undefined,
    imovelIds: readonly number[],
  ): Promise<void> {
    if (portalId !== undefined && portalId !== null) {
      const ok = await this.repo.portalExiste(portalId, tx);
      if (!ok) {
        throw new DominioErro("VALIDACAO", "Portal de origem inválido", {
          campos: { portal_origem_id: "Portal não encontrado ou inativo" },
        });
      }
    }
    if (corretorId !== undefined && corretorId !== null) {
      const ok = await this.repo.corretorElegivelExiste(corretorId, tx);
      if (!ok) {
        throw new DominioErro("VALIDACAO", "Corretor inválido ou pendente", {
          campos: { corretor_id: "Corretor não encontrado ou inelegível" },
        });
      }
    }
    if (imovelIds.length > 0) {
      await this.repo.verificarImoveisExistem(imovelIds, tx);
    }
  }

  async criar(dados: CriarLeadInput, ator: AtorAuditoria = {}): Promise<LeadDto> {
    const db = this.repo.exigirBanco();
    const imoveisNorm = normalizarImoveisComPrioridade(dados.imoveis);
    const temCompleto =
      dados.portal_origem_id != null && dados.corretor_id != null && imoveisNorm.length >= 1;

    if (dados.tipo_registro === "lead" && !temCompleto) {
      throw new DominioErro(
        "REGRA_NEGOCIO",
        "Lead completo exige portal de origem, corretor e ao menos um imóvel de interesse",
      );
    }

    const tipoRegistro: TipoRegistroLead =
      dados.tipo_registro === "contato" ? "contato" : temCompleto ? "lead" : "contato";

    const camposValidados = await this.camposService.validarValores("lead", dados.campos);
    const agora = this.relogio.agora();
    const dataLimiteSla = tipoRegistro === "lead" ? new Date(agora.getTime() + MS_UMA_HORA) : null;

    return db.transaction().execute(async (tx) => {
      await this.validarReferencias(
        tx,
        dados.portal_origem_id,
        dados.corretor_id,
        imoveisNorm.map((i) => i.imovel_id),
      );
      const codigo = await gerarProximoCodigo(tx, "LE");
      const criado = await this.repo.inserir(tx, {
        codigo,
        tipo_registro: tipoRegistro,
        nome: dados.nome,
        telefone: dados.telefone ?? null,
        email: dados.email ?? null,
        portal_origem_id: dados.portal_origem_id ?? null,
        corretor_id: dados.corretor_id ?? null,
        etapa: "novo",
        status_sla: "pendente",
        data_limite_sla: dataLimiteSla,
        orcamento_centavos: dados.orcamento_centavos ? BigInt(dados.orcamento_centavos) : null,
        preferencias: dados.preferencias ?? null,
        campos: camposValidados,
        criado_por: ator.usuarioId ?? null,
        criado_em: agora,
        atualizado_em: agora,
        imoveis: imoveisNorm,
      });

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "lead",
        entidadeId: String(criado.id),
        depois: {
          codigo: criado.codigo,
          tipo_registro: criado.tipo_registro,
          etapa: criado.etapa,
        },
      });

      return criado;
    });
  }

  async atualizar(
    id: number,
    dados: AtualizarLeadInput,
    ator: AtorComercial = {},
  ): Promise<LeadDto> {
    return this.aplicarCorrecaoDados(id, dados, ator);
  }

  async corrigir(id: number, dados: CorrigirLeadInput, ator: AtorComercial = {}): Promise<LeadDto> {
    return this.aplicarCorrecaoDados(id, dados, ator);
  }

  private async aplicarCorrecaoDados(
    id: number,
    dados: CorrigirLeadInput | AtualizarLeadInput,
    ator: AtorComercial,
  ): Promise<LeadDto> {
    const db = this.repo.exigirBanco();
    const imoveisNorm =
      dados.imoveis !== undefined ? normalizarImoveisComPrioridade(dados.imoveis) : undefined;
    const camposValidados =
      dados.campos !== undefined
        ? await this.camposService.validarValores("lead", dados.campos)
        : undefined;

    return db.transaction().execute(async (tx) => {
      const bloqueado = await this.repo.bloquearParaEtapa(id, tx);
      if (!bloqueado) {
        throw new DominioErro("NAO_ENCONTRADO", "Lead não encontrado");
      }
      await this.leadPolicy.exigirPermissaoEscritaLead(ator, bloqueado.corretor_id, tx);
      if (dados.versao !== undefined && bloqueado.versao !== dados.versao) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Lead foi alterado por outro usuário; recarregue os dados",
        );
      }

      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Lead não encontrado");
      }

      const novoPortal =
        dados.portal_origem_id !== undefined ? dados.portal_origem_id : atual.portal_origem_id;
      const qtdImoveis = imoveisNorm !== undefined ? imoveisNorm.length : atual.imoveis.length;

      if (atual.tipo_registro === "lead" && (!novoPortal || !atual.corretor_id || qtdImoveis < 1)) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Lead completo não pode perder portal, corretor ou todos os imóveis de interesse",
        );
      }

      await this.validarReferencias(
        tx,
        dados.portal_origem_id,
        undefined,
        imoveisNorm ? imoveisNorm.map((i) => i.imovel_id) : [],
      );

      // Correção nunca altera etapa, corretor nem SLA
      const atualizado = await this.repo.atualizar(
        id,
        bloqueado.versao,
        {
          ...(dados.nome !== undefined ? { nome: dados.nome } : {}),
          ...(dados.telefone !== undefined ? { telefone: dados.telefone } : {}),
          ...(dados.email !== undefined ? { email: dados.email } : {}),
          ...(dados.portal_origem_id !== undefined
            ? { portal_origem_id: dados.portal_origem_id }
            : {}),
          ...(dados.orcamento_centavos !== undefined
            ? {
                orcamento_centavos:
                  dados.orcamento_centavos !== null ? BigInt(dados.orcamento_centavos) : null,
              }
            : {}),
          ...(dados.preferencias !== undefined ? { preferencias: dados.preferencias } : {}),
          ...(camposValidados !== undefined ? { campos: camposValidados } : {}),
        },
        imoveisNorm,
        tx,
      );

      if (!atualizado) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Lead foi alterado por outro usuário; recarregue os dados",
        );
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "lead",
        entidadeId: String(id),
        antes: { nome: atual.nome, versao: atual.versao },
        depois: { nome: atualizado.nome, versao: atualizado.versao },
      });

      return atualizado;
    });
  }

  async listarContatosInvalidos() {
    return this.repo.listarContatosInvalidos();
  }

  async promover(id: number, dados: PromoverLeadInput, ator: AtorComercial = {}): Promise<LeadDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();
    const imoveisNorm =
      dados.imoveis !== undefined ? normalizarImoveisComPrioridade(dados.imoveis) : undefined;

    return db.transaction().execute(async (tx) => {
      const bloqueado = await this.repo.bloquearParaEtapa(id, tx);
      if (!bloqueado) {
        throw new DominioErro("NAO_ENCONTRADO", "Lead não encontrado");
      }
      await this.leadPolicy.exigirPermissaoEscritaLead(ator, bloqueado.corretor_id, tx);
      if (dados.versao !== undefined && bloqueado.versao !== dados.versao) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Lead foi alterado por outro usuário; recarregue os dados",
        );
      }
      if (bloqueado.tipo_registro !== "contato") {
        throw new DominioErro("REGRA_NEGOCIO", "Registro já é um lead completo");
      }

      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Lead não encontrado");
      }

      const portalId = dados.portal_origem_id ?? atual.portal_origem_id;
      const qtdImoveis = imoveisNorm !== undefined ? imoveisNorm.length : atual.imoveis.length;
      if (!portalId || qtdImoveis < 1) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Promover contato para lead exige portal de origem e ao menos um imóvel de interesse",
        );
      }

      let corretorId = dados.corretor_id ?? atual.corretor_id;
      if (!corretorId) {
        const estadoRodizio = await this.rodizio.obterEstadoRodizio(tx);
        corretorId = estadoRodizio.fila[0]?.corretor_id ?? null;
      }
      if (!corretorId) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Nenhum corretor elegível disponível para promover o contato a lead",
        );
      }

      await this.validarReferencias(
        tx,
        portalId,
        corretorId,
        imoveisNorm ? imoveisNorm.map((i) => i.imovel_id) : [],
      );

      const promovido = await this.repo.promoverParaLead(
        {
          id,
          versao: bloqueado.versao,
          nome: dados.nome ?? atual.nome,
          telefone: dados.telefone !== undefined ? dados.telefone : atual.telefone,
          email: dados.email !== undefined ? dados.email : atual.email,
          portalOrigemId: portalId,
          corretorId,
          dataLimiteSla: new Date(agora.getTime() + MS_UMA_HORA),
          ...(imoveisNorm !== undefined ? { imoveis: imoveisNorm } : {}),
        },
        tx,
      );

      if (!promovido) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Lead foi alterado por outro usuário; recarregue os dados",
        );
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "lead",
        entidadeId: String(id),
        antes: { tipo_registro: "contato", versao: bloqueado.versao },
        depois: { tipo_registro: "lead", corretor_id: corretorId, versao: promovido.versao },
      });

      return promovido;
    });
  }

  async remover(id: number, ator: AtorAuditoria = {}): Promise<void> {
    const db = this.repo.exigirBanco();
    await db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Lead não encontrado");
      }

      const ok = await marcarComoDeletado(tx, "leads", id);
      if (!ok) {
        throw new DominioErro("NAO_ENCONTRADO", "Lead não encontrado");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "apagar",
        entidade: "lead",
        entidadeId: String(id),
        antes: { codigo: atual.codigo, nome: atual.nome },
      });
    });
  }

  private async transicionarEtapa(
    id: number,
    params: {
      para: EtapaFunil;
      versao?: number;
      motivoPerda?: MotivoPerdaLead;
      motivoDetalhe?: string;
    },
    ator: AtorComercial = {},
  ): Promise<LeadDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const bloqueado = await this.repo.bloquearParaEtapa(id, tx);
      if (!bloqueado) {
        throw new DominioErro("NAO_ENCONTRADO", "Lead não encontrado");
      }
      await this.leadPolicy.exigirPermissaoEscritaLead(ator, bloqueado.corretor_id, tx);
      if (params.versao !== undefined && bloqueado.versao !== params.versao) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Lead foi alterado por outro usuário; recarregue os dados",
        );
      }
      if (bloqueado.tipo_registro !== "lead") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Contato parcial não participa do funil; promova a lead antes de mudar a etapa",
        );
      }

      validarTransicaoFunil(bloqueado.etapa, params.para);

      let motivoPerda: MotivoPerdaLead | null = null;
      let motivoDetalhe: string | null = null;
      let historicoMotivo: string | null = null;

      if (params.para === "perdido") {
        const detalhe = params.motivoDetalhe?.trim() ?? "";
        if (!params.motivoPerda || detalhe.length < 3) {
          throw new DominioErro(
            "VALIDACAO",
            "Perder lead exige motivo e detalhe com ao menos 3 caracteres",
          );
        }
        motivoPerda = params.motivoPerda;
        motivoDetalhe = detalhe;
        historicoMotivo = `${params.motivoPerda}: ${detalhe}`;
      }

      let inquilinoPessoaId = bloqueado.inquilino_pessoa_id;
      if (params.para === "ganho" && inquilinoPessoaId === null) {
        const fichaAtual = await this.repo.buscarPorId(id, tx);
        if (!fichaAtual?.imovel_principal_id || !fichaAtual.portal_origem_id) {
          throw new DominioErro(
            "REGRA_NEGOCIO",
            "Lead ganho exige imóvel principal e portal de origem para gerar cadastro de inquilino",
          );
        }
        if (fichaAtual.nome.trim().length < 2) {
          throw new DominioErro(
            "REGRA_NEGOCIO",
            "Lead precisa ter nome com ao menos 2 caracteres para gerar cadastro de inquilino",
          );
        }

        const pessoaInput = CriarPessoaSchema.parse({
          tipo_pessoa: "PF",
          nome: fichaAtual.nome.trim(),
          cpf_cnpj: null,
          telefone: fichaAtual.telefone,
          email: fichaAtual.email,
          emails_extras: [],
          observacoes: `Gerado automaticamente a partir do lead ${fichaAtual.codigo}`,
          papel_principal: "inquilino",
          papeis: ["inquilino"],
          pendente: true,
          campos: {},
          dados_inquilino: {
            imovel_referencia_id: fichaAtual.imovel_principal_id,
            portal_origem_id: fichaAtual.portal_origem_id,
            renda_centavos: null,
            garantia_observacao: null,
          },
        });
        const inquilinoCriado = await this.pessoas.criarNaTransacao(tx, pessoaInput, ator);
        inquilinoPessoaId = inquilinoCriado.id;
      }

      const atualizado = await this.repo.gravarTransicaoEtapa(
        {
          id,
          versao: bloqueado.versao,
          deEtapa: bloqueado.etapa,
          paraEtapa: params.para,
          motivoPerda,
          motivoDetalhe,
          historicoMotivo,
          usuarioId: ator.usuarioId ?? null,
          ...(inquilinoPessoaId !== undefined ? { inquilinoPessoaId } : {}),
        },
        tx,
      );

      if (!atualizado) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Lead foi alterado por outro usuário; recarregue os dados",
        );
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "lead",
        entidadeId: String(id),
        antes: { etapa: bloqueado.etapa, versao: bloqueado.versao },
        depois: {
          etapa: atualizado.etapa,
          versao: atualizado.versao,
          ...(motivoPerda ? { motivo_perda: motivoPerda } : {}),
        },
      });

      return atualizado;
    });
  }

  async alterarEtapa(
    id: number,
    dados: AlterarEtapaLeadInput,
    ator: AtorComercial = {},
  ): Promise<LeadDto> {
    return this.transicionarEtapa(
      id,
      {
        para: dados.para,
        versao: dados.versao,
        ...(dados.motivo ? { motivoPerda: dados.motivo } : {}),
        ...(dados.detalhe ? { motivoDetalhe: dados.detalhe } : {}),
      },
      ator,
    );
  }

  async perder(id: number, dados: PerderLeadInput, ator: AtorComercial = {}): Promise<LeadDto> {
    return this.transicionarEtapa(
      id,
      {
        para: "perdido",
        ...(dados.versao !== undefined ? { versao: dados.versao } : {}),
        motivoPerda: dados.motivo,
        motivoDetalhe: dados.detalhe,
      },
      ator,
    );
  }

  async reativar(id: number, dados: ReativarLeadInput, ator: AtorComercial = {}): Promise<LeadDto> {
    return this.transicionarEtapa(
      id,
      {
        para: dados.para,
        ...(dados.versao !== undefined ? { versao: dados.versao } : {}),
      },
      ator,
    );
  }

  async registrarInteracao(
    id: number,
    dados: RegistrarInteracaoLeadInput,
    ator: AtorComercial = {},
  ) {
    const db = this.repo.exigirBanco();
    const realizadaEm = dados.realizada_em ? new Date(dados.realizada_em) : this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const bloqueado = await this.repo.bloquearParaEtapa(id, tx);
      if (!bloqueado) {
        throw new DominioErro("NAO_ENCONTRADO", "Lead não encontrado");
      }
      await this.leadPolicy.exigirPermissaoEscritaLead(ator, bloqueado.corretor_id, tx);

      const resultado = await this.repo.inserirInteracao(
        {
          leadId: id,
          canal: dados.canal,
          direcao: dados.direcao,
          resultado: dados.resultado,
          realizadaEm,
          usuarioId: ator.usuarioId ?? null,
          atualizarPrimeiroContato: bloqueado.data_primeiro_contato === null,
        },
        tx,
      );

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "lead_interacao",
        entidadeId: String(resultado.interacao.id),
        depois: {
          lead_id: id,
          canal: dados.canal,
          direcao: dados.direcao,
          primeiro_contato: bloqueado.data_primeiro_contato === null,
        },
      });

      return resultado;
    });
  }

  async criarFollowUp(id: number, dados: CriarFollowUpLeadInput, ator: AtorComercial = {}) {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const bloqueado = await this.repo.bloquearParaEtapa(id, tx);
      if (!bloqueado) {
        throw new DominioErro("NAO_ENCONTRADO", "Lead não encontrado");
      }
      await this.leadPolicy.exigirPermissaoEscritaLead(ator, bloqueado.corretor_id, tx);

      const resultado = await this.repo.criarOuObterFollowUp(
        {
          leadId: id,
          tipo: dados.tipo,
          dataAgendada: dados.data_agendada,
          observacao: dados.observacao ?? null,
          usuarioId: ator.usuarioId ?? null,
        },
        tx,
      );

      if (!resultado.duplicado) {
        await this.auditoria.registrar(tx, {
          usuarioId: ator.usuarioId ?? null,
          ip: ator.ip ?? null,
          acao: "criar",
          entidade: "lead_followup",
          entidadeId: String(resultado.followup.id),
          depois: {
            lead_id: id,
            tipo: dados.tipo,
            data_agendada: dados.data_agendada,
          },
        });
      }

      return resultado;
    });
  }

  async alterarStatusFollowUp(
    followUpId: number,
    novoStatus: "concluido" | "cancelado",
    ator: AtorComercial = {},
  ) {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();
    return db.transaction().execute(async (tx) => {
      await this.leadPolicy.exigirPermissaoEscritaPorFollowUp(ator, followUpId, tx);
      const { anterior, atual } = await this.repo.atualizarStatusFollowUp(
        followUpId,
        novoStatus,
        agora,
        tx,
      );

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "lead_followup",
        entidadeId: String(followUpId),
        antes: { status: anterior.status },
        depois: { status: atual.status },
      });

      return atual;
    });
  }

  async reatribuir(
    id: number,
    dados: ReatribuirLeadInput,
    ator: AtorAuditoria = {},
  ): Promise<LeadDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const bloqueado = await this.repo.bloquearParaEtapa(id, tx);
      if (!bloqueado) {
        throw new DominioErro("NAO_ENCONTRADO", "Lead não encontrado");
      }
      if (dados.versao !== undefined && bloqueado.versao !== dados.versao) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Lead foi alterado por outro usuário; recarregue os dados",
        );
      }

      const corretorValido = await this.repo.corretorElegivelExiste(dados.corretorId, tx);
      if (!corretorValido) {
        throw new DominioErro("VALIDACAO", "Corretor de destino inválido ou pendente", {
          campos: { corretorId: "Corretor não encontrado ou inelegível" },
        });
      }

      if (bloqueado.corretor_id === dados.corretorId) {
        throw new DominioErro("REGRA_NEGOCIO", "Lead já está atribuído a este corretor");
      }

      const atualizado = await this.repo.reatribuirCorretor(
        {
          id,
          versao: bloqueado.versao,
          deCorretorId: bloqueado.corretor_id,
          paraCorretorId: dados.corretorId,
          motivo: dados.motivo,
          origem: "manual",
          autorUsuarioId: ator.usuarioId ?? null,
        },
        tx,
      );

      if (!atualizado) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Lead foi alterado por outro usuário; recarregue os dados",
        );
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "lead",
        entidadeId: String(id),
        antes: { corretor_id: bloqueado.corretor_id, versao: bloqueado.versao },
        depois: {
          corretor_id: atualizado.corretor_id,
          motivo_reatribuicao: dados.motivo,
          versao: atualizado.versao,
        },
      });

      return atualizado;
    });
  }

  async gerarWhatsapp(id: number, query: QueryWhatsappLeadInput) {
    const lead = await this.buscarPorId(id);
    if (!lead.telefone) {
      throw new DominioErro("REGRA_NEGOCIO", "Lead sem telefone cadastrado para abrir WhatsApp");
    }

    const modelo = await this.modelos.obterModelo("followup_lead");
    const imovelPrincipal = lead.imoveis[0];
    const imovelDescricao = imovelPrincipal
      ? `${imovelPrincipal.imovel_codigo} (${imovelPrincipal.imovel_endereco})`
      : "imóvel de seu interesse";

    const templateBase = query.texto ?? modelo.texto;
    const mensagem = renderizarModeloMensagem(templateBase, {
      nome: lead.nome,
      imovel: imovelDescricao,
      codigo: lead.codigo,
    });

    const link = montarLinkWaMe({
      telefone: lead.telefone,
      mensagem,
      ddd: query.ddd,
      ddi: query.ddi,
    });

    return {
      ...link,
      modelo_versao: modelo.versao,
    };
  }

  async registrarWhatsapp(id: number, dados: RegistrarWhatsappLeadInput, ator: AtorComercial = {}) {
    const resInteracao = await this.registrarInteracao(
      id,
      {
        canal: "whatsapp",
        direcao: "realizada",
        resultado: dados.resultado ?? "Contato iniciado via link do WhatsApp",
        ...(dados.realizada_em ? { realizada_em: dados.realizada_em } : {}),
      },
      ator,
    );

    const hoje = dataHojeSaoPaulo(this.relogio.agora());
    return {
      ...resInteracao,
      sugestao_followup: {
        tipo: "whatsapp" as const,
        data_agendada: somarDias(hoje, 2),
        observacao: "Retornar contato enviado pelo WhatsApp",
      },
    };
  }
}
