import { Inject, Injectable } from "@nestjs/common";
import {
  type AtualizarGarantiaInput,
  type CriarGarantiaInput,
  DominioErro,
  dataHojeSaoPaulo,
  type StatusGarantia,
} from "@pinciara/shared";
import type { Transaction } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { type AtorAuditoria, AuditoriaService } from "../nucleo/auditoria/auditoria.service.js";
import { RELOGIO_TOKEN, type Relogio } from "../shared-kernel/relogio.js";
import { ContratosRepository } from "./contratos.repository.js";
import { ContratoEventosRepository } from "./eventos/contrato-eventos.repository.js";
import {
  type GarantiaDto,
  GarantiasRepository,
  type PendenciaGarantiaDto,
} from "./garantias.repository.js";

@Injectable()
export class GarantiasService {
  constructor(
    @Inject(GarantiasRepository) private readonly repo: GarantiasRepository,
    @Inject(ContratosRepository) private readonly contratosRepo: ContratosRepository,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
    @Inject(ContratoEventosRepository) private readonly eventosRepo: ContratoEventosRepository,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
  ) {}

  async listarPendencias(): Promise<{ dados: PendenciaGarantiaDto[]; total: number }> {
    const dados = await this.repo.listarPendencias();
    return { dados, total: dados.length };
  }

  private async validarFiador(pessoaId: number, tx: Transaction<BancoDados>): Promise<void> {
    const estado = await this.repo.verificarFiadorElegivel(pessoaId, tx);
    if (!estado.encontrado) {
      throw new DominioErro("NAO_ENCONTRADO", `Pessoa #${pessoaId} não encontrada`);
    }
    if (!estado.temPapelFiador) {
      throw new DominioErro("REGRA_NEGOCIO", `Pessoa #${pessoaId} não possui o papel de fiador`);
    }
    if (estado.pendente) {
      throw new DominioErro(
        "REGRA_NEGOCIO",
        `Fiador #${pessoaId} está pendente de conclusão cadastral`,
      );
    }
  }

  async criar(
    contratoId: number,
    dados: CriarGarantiaInput,
    ator: AtorAuditoria = {},
  ): Promise<GarantiaDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const contrato = await this.contratosRepo.buscarPorId(contratoId, tx, { travar: true });
      if (!contrato) {
        throw new DominioErro("NAO_ENCONTRADO", "Contrato não encontrado");
      }
      if (contrato.status === "encerrado" || contrato.status === "rescindido") {
        throw new DominioErro("REGRA_NEGOCIO", "Contrato finalizado não aceita novas garantias");
      }

      let statusFinal: StatusGarantia = dados.status ?? "pendente";
      if (dados.tipo === "sem_garantia") {
        statusFinal = "pendente";
      }

      if (dados.tipo === "fiador") {
        if (!dados.fiador_pessoa_id) {
          throw new DominioErro("VALIDACAO", "Fiador obrigatório para garantia de fiança", {
            campos: { fiador_pessoa_id: "Informe a pessoa fiadora" },
          });
        }
        await this.validarFiador(dados.fiador_pessoa_id, tx);
      }

      const criada = await this.repo.inserir(
        contratoId,
        {
          ...dados,
          statusFinal,
          criadoPor: ator.usuarioId ?? null,
        },
        tx,
      );

      await this.repo.sincronizarFiadorContrato(contratoId, tx);

      await this.eventosRepo.registrarEvento(tx, {
        contratoId,
        tipo: "garantia",
        dataEvento: dataHojeSaoPaulo(this.relogio.agora()),
        payload: { garantia_id: criada.id, tipo: criada.tipo, status: criada.status },
        criadoPor: ator.usuarioId ?? null,
      });

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "garantia",
        entidadeId: criada.id,
        antes: null,
        depois: criada,
      });

      return criada;
    });
  }

  async atualizar(
    id: number,
    dados: AtualizarGarantiaInput,
    ator: AtorAuditoria = {},
  ): Promise<GarantiaDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx, true);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Garantia não encontrada");
      }

      const tipoFinal = dados.tipo ?? atual.tipo;
      const fiadorFinal =
        dados.fiador_pessoa_id !== undefined ? dados.fiador_pessoa_id : atual.fiador_pessoa_id;
      const statusFinal = dados.status ?? atual.status;

      if (tipoFinal === "sem_garantia" && statusFinal === "ativa") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Garantia do tipo 'sem_garantia' não pode ser marcada como ativa",
        );
      }
      if (tipoFinal === "fiador") {
        if (!fiadorFinal) {
          throw new DominioErro("VALIDACAO", "Informe o fiador para garantia de fiança", {
            campos: { fiador_pessoa_id: "Informe a pessoa fiadora" },
          });
        }
        await this.validarFiador(fiadorFinal, tx);
      }

      const atualizada = await this.repo.atualizarComVersao(id, dados, tx);
      if (!atualizada) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Registro alterado por outro usuário; recarregue antes de salvar",
        );
      }

      await this.repo.sincronizarFiadorContrato(atual.contrato_id, tx);

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "garantia",
        entidadeId: id,
        antes: atual,
        depois: atualizada,
      });

      return atualizada;
    });
  }
}
