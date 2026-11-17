import { Inject, Injectable } from "@nestjs/common";
import {
  type AplicarReajusteInput,
  type CriarIndiceEconomicoInput,
  calcularAniversarioReajuste,
  DominioErro,
  dataHojeSaoPaulo,
  type FiltroIndicesEconomicosInput,
  somarDias,
} from "@pinciara/shared";
import { type AtorAuditoria, AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import { ContratosRepository } from "../contratos.repository.js";
import { ContratoEventosRepository } from "../eventos/contrato-eventos.repository.js";
import {
  type IndiceEconomicoDto,
  IndicesReajustesRepository,
  type ReajusteDto,
} from "./indices-reajustes.repository.js";
import { calcularProximoAniversarioContrato, calcularValorReajustado } from "./reajuste-calculo.js";

export interface ContratoAReajustarDto {
  contrato_id: number;
  contrato_codigo: string;
  imovel_codigo: string;
  status: string;
  data_base: string;
  proximo_aniversario: string;
  indice_reajuste: string;
  aluguel_atual_centavos: string;
}

@Injectable()
export class IndicesReajustesService {
  constructor(
    @Inject(IndicesReajustesRepository) private readonly repo: IndicesReajustesRepository,
    @Inject(ContratosRepository) private readonly contratosRepo: ContratosRepository,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
    @Inject(ContratoEventosRepository) private readonly eventosRepo: ContratoEventosRepository,
  ) {}

  async listarIndices(filtros: FiltroIndicesEconomicosInput) {
    const dados = await this.repo.listarIndices(filtros);
    return { dados, total: dados.length };
  }

  async criarIndice(
    dados: CriarIndiceEconomicoInput,
    ator: AtorAuditoria = {},
  ): Promise<IndiceEconomicoDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const existente = await this.repo.buscarIndicePorCompetencia(
        dados.indice,
        dados.competencia,
        tx,
      );
      if (existente) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Índice ${dados.indice} já cadastrado para a competência ${dados.competencia}`,
        );
      }

      const criado = await this.repo.inserirIndice(
        {
          ...dados,
          criadoPor: ator.usuarioId ?? null,
        },
        tx,
      );

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "indice_economico",
        entidadeId: criado.id,
        antes: null,
        depois: criado,
      });

      return criado;
    });
  }

  async aplicarReajuste(
    contratoId: number,
    dados: AplicarReajusteInput,
    ator: AtorAuditoria = {},
  ): Promise<ReajusteDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const contrato = await this.contratosRepo.buscarPorId(contratoId, tx, { travar: true });
      if (!contrato) {
        throw new DominioErro("NAO_ENCONTRADO", "Contrato não encontrado");
      }
      if (contrato.status !== "ativo" && contrato.status !== "em_renovacao") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Apenas contratos ativos ou em renovação podem ser reajustados",
        );
      }

      const existente = await this.repo.buscarReajustePorCompetencia(
        contratoId,
        dados.competencia,
        tx,
      );
      if (existente) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Contrato já reajustado na competência ${dados.competencia}`,
        );
      }

      const indiceFinal = dados.indice ?? contrato.indice_reajuste;
      const indiceReg = await this.repo.buscarIndicePorCompetencia(
        indiceFinal,
        dados.competencia,
        tx,
      );
      if (!indiceReg) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Índice ${indiceFinal} sem variação cadastrada para ${dados.competencia}`,
        );
      }

      const variacaoPb = indiceReg.acumulado_12m_pb ?? indiceReg.variacao_pb;
      const aluguelAnterior = BigInt(contrato.aluguel_centavos);
      const calc = calcularValorReajustado(aluguelAnterior, variacaoPb, {
        permitirDeflacao: dados.permitir_deflacao,
      });

      const anoReajuste = Number.parseInt(dados.competencia.slice(0, 4), 10);
      const dataAniversario = calcularAniversarioReajuste(contrato.data_base, anoReajuste);

      const gravado = await this.repo.inserirReajusteEAtualizarContrato(
        {
          contratoId,
          indice: indiceFinal,
          competencia: dados.competencia,
          dataAniversario,
          aluguelAnteriorCentavos: aluguelAnterior,
          variacaoIndicePb: variacaoPb,
          variacaoAplicadaPb: calc.variacaoAplicadaPb,
          aluguelReajustadoCentavos: calc.aluguelReajustadoCentavos,
          deflacaoBloqueada: calc.deflacaoBloqueada,
          permitirDeflacao: dados.permitir_deflacao,
          criadoPor: ator.usuarioId ?? null,
        },
        tx,
      );

      await this.eventosRepo.registrarEvento(tx, {
        contratoId,
        tipo: "reajuste",
        dataEvento: dataHojeSaoPaulo(this.relogio.agora()),
        payload: {
          reajuste_id: gravado.id,
          indice: indiceFinal,
          competencia: dados.competencia,
          aluguel_anterior_centavos: contrato.aluguel_centavos,
          aluguel_reajustado_centavos: gravado.aluguel_reajustado_centavos,
          variacao_aplicada_pb: gravado.variacao_aplicada_pb,
          deflacao_bloqueada: gravado.deflacao_bloqueada,
        },
        criadoPor: ator.usuarioId ?? null,
      });

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "contrato",
        entidadeId: contratoId,
        antes: { aluguel_centavos: contrato.aluguel_centavos },
        depois: {
          aluguel_centavos: gravado.aluguel_reajustado_centavos,
          reajuste_id: gravado.id,
          competencia: dados.competencia,
        },
      });

      return gravado;
    });
  }

  async listarAReajustar(horizonteDias: number): Promise<{
    referencia: string;
    horizonte: number;
    dados: ContratoAReajustarDto[];
    total: number;
  }> {
    const hojeIso = dataHojeSaoPaulo(this.relogio.agora());
    const limiteIso = somarDias(hojeIso, horizonteDias);
    const contratos = await this.repo.listarContratosParaProjecao();

    const dados: ContratoAReajustarDto[] = [];
    for (const c of contratos) {
      const proximoAniv = calcularProximoAniversarioContrato(c.data_base, hojeIso);
      if (proximoAniv >= hojeIso && proximoAniv <= limiteIso && proximoAniv <= c.fim) {
        dados.push({
          contrato_id: c.contrato_id,
          contrato_codigo: c.contrato_codigo,
          imovel_codigo: c.imovel_codigo,
          status: c.status,
          data_base: c.data_base,
          proximo_aniversario: proximoAniv,
          indice_reajuste: c.indice_reajuste,
          aluguel_atual_centavos: c.aluguel_centavos.toString(),
        });
      }
    }

    dados.sort((a, b) => a.proximo_aniversario.localeCompare(b.proximo_aniversario));

    return {
      referencia: hojeIso,
      horizonte: horizonteDias,
      dados,
      total: dados.length,
    };
  }
}
