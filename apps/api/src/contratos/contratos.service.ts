import { Inject, Injectable } from "@nestjs/common";
import {
  type AtualizarContratoInput,
  type CotaInquilinoInput,
  type CriarContratoInput,
  cotasSomamCemPorCento,
  DominioErro,
  dataHojeSaoPaulo,
  type FiltroContratosInput,
} from "@pinciara/shared";
import type { Transaction } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { type AtorAuditoria, AuditoriaService } from "../nucleo/auditoria/auditoria.service.js";
import { CamposPersonalizadosService } from "../nucleo/campos-personalizados/campos-personalizados.service.js";
import { RELOGIO_TOKEN, type Relogio } from "../shared-kernel/relogio.js";
import { gerarProximoCodigo } from "../shared-kernel/sequencias.js";
import { type ContratoDto, ContratosRepository } from "./contratos.repository.js";
import { ContratoEventosRepository } from "./eventos/contrato-eventos.repository.js";

@Injectable()
export class ContratosService {
  constructor(
    @Inject(ContratosRepository) private readonly repo: ContratosRepository,
    @Inject(CamposPersonalizadosService)
    private readonly camposService: CamposPersonalizadosService,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
    @Inject(ContratoEventosRepository) private readonly eventosRepo: ContratoEventosRepository,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
  ) {}

  async listar(filtros: FiltroContratosInput) {
    return this.repo.listar(filtros);
  }

  async buscarPorId(id: number): Promise<ContratoDto> {
    const contrato = await this.repo.buscarPorId(id);
    if (!contrato) {
      throw new DominioErro("NAO_ENCONTRADO", "Contrato não encontrado");
    }
    return contrato;
  }

  private async validarInquilinos(
    inquilinos: readonly CotaInquilinoInput[],
    tx: Transaction<BancoDados>,
  ): Promise<void> {
    if (!cotasSomamCemPorCento(inquilinos.map((i) => i.cota_pb))) {
      throw new DominioErro("REGRA_NEGOCIO", "COTAS_INQUILINOS_NAO_SOMAM_100");
    }
    const idsVistos = new Set<number>();
    for (const item of inquilinos) {
      if (idsVistos.has(item.pessoa_id)) {
        throw new DominioErro("REGRA_NEGOCIO", "Inquilino repetido no contrato");
      }
      idsVistos.add(item.pessoa_id);

      const estado = await this.repo.buscarInquilinoElegivel(item.pessoa_id, tx);
      if (!estado.encontrado) {
        throw new DominioErro("NAO_ENCONTRADO", `Pessoa #${item.pessoa_id} não encontrada`);
      }
      if (!estado.temPapelInquilino) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Pessoa #${item.pessoa_id} não possui o papel de inquilino`,
        );
      }
      if (estado.pendente) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Pessoa #${item.pessoa_id} está pendente de conclusão cadastral`,
        );
      }
    }
  }

  async criar(dados: CriarContratoInput, ator: AtorAuditoria = {}): Promise<ContratoDto> {
    const camposValidados = await this.camposService.validarValores("contrato", dados.campos);
    const db = this.repo.exigirBanco();

    return db.transaction().execute(async (tx) => {
      const imovel = await this.repo.buscarImovelParaContrato(dados.imovel_id, tx);
      if (!imovel) {
        throw new DominioErro("NAO_ENCONTRADO", "Imóvel não encontrado");
      }
      if (imovel.pendente) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Imóvel pendente de revisão não pode receber contrato",
        );
      }

      if (dados.inquilinos && dados.inquilinos.length > 0) {
        await this.validarInquilinos(dados.inquilinos, tx);
      }

      const codigo = await gerarProximoCodigo(tx, "CT");
      const criado = await this.repo.inserir(
        {
          ...dados,
          codigo,
          criadoPor: ator.usuarioId ?? null,
        },
        camposValidados,
        tx,
      );

      await this.eventosRepo.registrarEvento(tx, {
        contratoId: criado.id,
        tipo: "criado",
        dataEvento: dataHojeSaoPaulo(this.relogio.agora()),
        payload: {
          codigo: criado.codigo,
          aluguel_centavos: criado.aluguel_centavos,
          inicio: criado.inicio,
          fim: criado.fim,
        },
        criadoPor: ator.usuarioId ?? null,
      });

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "contrato",
        entidadeId: criado.id,
        antes: null,
        depois: criado,
      });

      return criado;
    });
  }

  async definirInquilinos(
    id: number,
    inquilinos: readonly CotaInquilinoInput[],
    ator: AtorAuditoria = {},
  ): Promise<ContratoDto> {
    if (!cotasSomamCemPorCento(inquilinos.map((i) => i.cota_pb))) {
      throw new DominioErro("REGRA_NEGOCIO", "COTAS_INQUILINOS_NAO_SOMAM_100");
    }

    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx, { travar: true });
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Contrato não encontrado");
      }
      if (atual.status === "encerrado" || atual.status === "rescindido") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Contrato encerrado ou rescindido não aceita alteração de inquilinos",
        );
      }

      await this.validarInquilinos(inquilinos, tx);

      const atualizado = await this.repo.substituirInquilinos(id, inquilinos, tx);
      if (!atualizado) {
        throw new DominioErro("NAO_ENCONTRADO", "Contrato não encontrado");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "contrato_inquilinos",
        entidadeId: id,
        antes: { inquilinos: atual.inquilinos },
        depois: { inquilinos: atualizado.inquilinos },
      });

      return atualizado;
    });
  }

  async ativar(id: number, ator: AtorAuditoria = {}): Promise<ContratoDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx, { travar: true });
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Contrato não encontrado");
      }
      if (atual.status !== "pendente") {
        throw new DominioErro("REGRA_NEGOCIO", "Apenas contratos pendentes podem ser ativados");
      }

      const imovel = await this.repo.buscarImovelParaContrato(atual.imovel_id, tx);
      if (!imovel || imovel.pendente) {
        throw new DominioErro("REGRA_NEGOCIO", "Imóvel inválido ou pendente para ativar contrato");
      }

      const ativos = atual.inquilinos.filter((i) => i.ativo);
      if (ativos.length === 0) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Contrato exige ao menos um inquilino para ser ativado",
        );
      }
      await this.validarInquilinos(
        ativos.map((i) => ({ pessoa_id: i.pessoa_id, cota_pb: i.cota_pb })),
        tx,
      );

      const ativado = await this.repo.marcarAtivo(id, atual.imovel_id, tx);

      await this.eventosRepo.registrarEvento(tx, {
        contratoId: id,
        tipo: "ativacao",
        dataEvento: dataHojeSaoPaulo(this.relogio.agora()),
        payload: { inquilinos: ativado.inquilinos.length },
        criadoPor: ator.usuarioId ?? null,
      });

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "contrato",
        entidadeId: id,
        antes: { status: atual.status, versao: atual.versao },
        depois: { status: ativado.status, versao: ativado.versao },
      });

      return ativado;
    });
  }

  async atualizar(
    id: number,
    dados: AtualizarContratoInput,
    ator: AtorAuditoria = {},
  ): Promise<ContratoDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx, { travar: true });
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Contrato não encontrado");
      }
      if (atual.status === "encerrado" || atual.status === "rescindido") {
        throw new DominioErro("REGRA_NEGOCIO", "Contrato finalizado não pode ser editado");
      }

      const inicioFinal = dados.inicio ?? atual.inicio;
      const fimFinal = dados.fim ?? atual.fim;
      if (fimFinal < inicioFinal) {
        throw new DominioErro("VALIDACAO", "Data de fim não pode ser anterior ao início", {
          campos: { fim: "Data de fim anterior ao início do contrato" },
        });
      }

      const camposValidados =
        dados.campos !== undefined
          ? await this.camposService.validarValores("contrato", dados.campos, atual.campos)
          : undefined;

      const alterado = await this.repo.atualizarComVersao(id, dados, camposValidados, tx);
      if (!alterado) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Registro alterado por outro usuário; recarregue antes de salvar",
        );
      }

      await this.repo.sincronizarLocacaoImovel(atual.imovel_id, tx);

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "contrato",
        entidadeId: id,
        antes: atual,
        depois: alterado,
      });

      return alterado;
    });
  }

  async apagarParaLixeira(id: number, ator: AtorAuditoria = {}): Promise<void> {
    const db = this.repo.exigirBanco();
    await db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx, { travar: true });
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Contrato não encontrado");
      }

      const deps = await this.repo.listarDependencias(id, tx);
      if (deps.length > 0) {
        throw new DominioErro(
          "DEPENDENCIA",
          `Não é possível excluir contrato com dependências: ${deps.join(", ")}`,
          { detalhes: { dependencias: deps } },
        );
      }

      await this.repo.moverParaLixeira(id, tx);
      await this.repo.sincronizarLocacaoImovel(atual.imovel_id, tx);

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "apagar",
        entidade: "contrato",
        entidadeId: id,
        antes: atual,
        depois: null,
      });
    });
  }
}
