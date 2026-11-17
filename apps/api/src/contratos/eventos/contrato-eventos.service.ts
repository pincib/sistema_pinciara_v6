import { Inject, Injectable } from "@nestjs/common";
import {
  type CriarAditivoInput,
  DominioErro,
  dataHojeSaoPaulo,
  type RescindirContratoInput,
  type SimularRescisaoInput,
} from "@pinciara/shared";
import { type AtorAuditoria, AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import { type ContratoDto, ContratosRepository } from "../contratos.repository.js";
import {
  type ContratoEventoDto,
  ContratoEventosRepository,
} from "./contrato-eventos.repository.js";
import { type CalculoRescisaoResultado, calcularRescisaoLei8245 } from "./rescisao-calculo.js";

@Injectable()
export class ContratoEventosService {
  constructor(
    @Inject(ContratoEventosRepository) private readonly eventosRepo: ContratoEventosRepository,
    @Inject(ContratosRepository) private readonly contratosRepo: ContratosRepository,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
  ) {}

  async listarLinhaDoTempo(
    contratoId: number,
  ): Promise<{ dados: ContratoEventoDto[]; total: number }> {
    const contrato = await this.contratosRepo.buscarPorId(contratoId);
    if (!contrato) {
      throw new DominioErro("NAO_ENCONTRADO", "Contrato não encontrado");
    }
    const dados = await this.eventosRepo.listarPorContrato(contratoId);
    return { dados, total: dados.length };
  }

  async registrarAditivo(
    contratoId: number,
    dados: CriarAditivoInput,
    ator: AtorAuditoria = {},
  ): Promise<{ contrato: ContratoDto; evento: ContratoEventoDto }> {
    const db = this.contratosRepo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await this.contratosRepo.buscarPorId(contratoId, tx, { travar: true });
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Contrato não encontrado");
      }
      if (atual.status === "encerrado" || atual.status === "rescindido") {
        throw new DominioErro("REGRA_NEGOCIO", "Contrato finalizado não aceita aditivos");
      }

      if (dados.novo_fim && dados.novo_fim < atual.inicio) {
        throw new DominioErro("VALIDACAO", "Nova data de término anterior ao início do contrato", {
          campos: { novo_fim: "Data de fim não pode ser anterior ao início" },
        });
      }

      const alterado = await this.contratosRepo.atualizarComVersao(
        contratoId,
        {
          versao: dados.versao,
          ...(dados.novo_fim !== undefined ? { fim: dados.novo_fim } : {}),
          ...(dados.novo_aluguel_centavos !== undefined
            ? { aluguel_centavos: dados.novo_aluguel_centavos }
            : {}),
          ...(dados.novo_dia_vencimento !== undefined
            ? { dia_vencimento: dados.novo_dia_vencimento }
            : {}),
          ...(dados.nova_taxa_adm_pb !== undefined ? { taxa_adm_pb: dados.nova_taxa_adm_pb } : {}),
        },
        undefined,
        tx,
      );

      if (!alterado) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Registro alterado por outro usuário; recarregue antes de registrar aditivo",
        );
      }

      const dataEvento = dados.data_evento ?? dataHojeSaoPaulo(this.relogio.agora());
      const evento = await this.eventosRepo.registrarEvento(tx, {
        contratoId,
        tipo: "aditivo",
        dataEvento,
        payload: {
          descricao: dados.descricao,
          antes: {
            fim: atual.fim,
            aluguel_centavos: atual.aluguel_centavos,
            dia_vencimento: atual.dia_vencimento,
            taxa_adm_pb: atual.taxa_adm_pb,
          },
          depois: {
            fim: alterado.fim,
            aluguel_centavos: alterado.aluguel_centavos,
            dia_vencimento: alterado.dia_vencimento,
            taxa_adm_pb: alterado.taxa_adm_pb,
          },
        },
        criadoPor: ator.usuarioId ?? null,
      });

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "contrato_aditivo",
        entidadeId: contratoId,
        antes: {
          fim: atual.fim,
          aluguel_centavos: atual.aluguel_centavos,
        },
        depois: {
          evento_id: evento.id,
          fim: alterado.fim,
          aluguel_centavos: alterado.aluguel_centavos,
        },
      });

      return { contrato: alterado, evento };
    });
  }

  async simularRescisao(
    contratoId: number,
    dados: SimularRescisaoInput,
  ): Promise<CalculoRescisaoResultado> {
    const contrato = await this.contratosRepo.buscarPorId(contratoId);
    if (!contrato) {
      throw new DominioErro("NAO_ENCONTRADO", "Contrato não encontrado");
    }

    return calcularRescisaoLei8245({
      inicioIso: contrato.inicio,
      fimIso: contrato.fim,
      dataRescisaoIso: dados.data_rescisao,
      aluguelCentavos: BigInt(contrato.aluguel_centavos),
      multaMeses: contrato.multa_rescisao_meses,
      multaFixaCentavos:
        contrato.multa_rescisao_centavos !== null ? BigInt(contrato.multa_rescisao_centavos) : null,
    });
  }

  async rescindir(
    contratoId: number,
    dados: RescindirContratoInput,
    ator: AtorAuditoria = {},
  ): Promise<{
    contrato: ContratoDto;
    calculo: CalculoRescisaoResultado;
    evento: ContratoEventoDto;
  }> {
    const db = this.contratosRepo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await this.contratosRepo.buscarPorId(contratoId, tx, { travar: true });
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Contrato não encontrado");
      }
      if (atual.status !== "ativo" && atual.status !== "em_renovacao") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Apenas contratos ativos ou em renovação podem ser rescindidos",
        );
      }
      if (dados.versao !== undefined && atual.versao !== dados.versao) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Registro alterado por outro usuário; recarregue antes de rescindir",
        );
      }

      const calculo = calcularRescisaoLei8245({
        inicioIso: atual.inicio,
        fimIso: atual.fim,
        dataRescisaoIso: dados.data_rescisao,
        aluguelCentavos: BigInt(atual.aluguel_centavos),
        multaMeses: atual.multa_rescisao_meses,
        multaFixaCentavos:
          atual.multa_rescisao_centavos !== null ? BigInt(atual.multa_rescisao_centavos) : null,
      });

      const rescindido = await this.contratosRepo.marcarRescindido(contratoId, atual.imovel_id, tx);

      const evento = await this.eventosRepo.registrarEvento(tx, {
        contratoId,
        tipo: "rescisao",
        dataEvento: dados.data_rescisao,
        payload: {
          motivo: dados.motivo ?? null,
          ...calculo,
        },
        criadoPor: ator.usuarioId ?? null,
      });

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "contrato",
        entidadeId: contratoId,
        antes: { status: atual.status, versao: atual.versao },
        depois: {
          status: rescindido.status,
          versao: rescindido.versao,
          evento_id: evento.id,
          multa_proporcional_centavos: calculo.multa_proporcional_centavos,
        },
      });

      return { contrato: rescindido, calculo, evento };
    });
  }
}
