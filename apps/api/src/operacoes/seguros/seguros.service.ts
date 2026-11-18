import { Inject, Injectable } from "@nestjs/common";
import {
  type AtualizarSeguroInput,
  type CancelarSeguroInput,
  type CriarSeguroInput,
  type CriarSinistroSeguroInput,
  DominioErro,
  dataHojeSaoPaulo,
  type EstadoSeguro,
  type FiltroSegurosInput,
  type RenovarSeguroInput,
  somarDias,
} from "@pinciara/shared";
import { sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import type { AtorComercial } from "../../comercial/lead.policy.js";
import { AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import { gerarProximoCodigo } from "../../shared-kernel/sequencias.js";
import { marcarComoDeletado } from "../../shared-kernel/soft-delete.js";
import { type SeguroDto, SegurosRepository } from "./seguros.repository.js";

function calcularEstadoVigencia(vigenciaFim: string, hojeIso: string): EstadoSeguro {
  if (vigenciaFim < hojeIso) {
    return "vencido";
  }
  if (vigenciaFim <= somarDias(hojeIso, 30)) {
    return "a_vencer";
  }
  return "ativo";
}

@Injectable()
export class SegurosService {
  constructor(
    @Inject(SegurosRepository) private readonly repo: SegurosRepository,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
  ) {}

  private async validarContratoDoImovel(
    tx: Transaction<BancoDados>,
    contratoId: number | null | undefined,
    imovelId: number,
  ): Promise<void> {
    if (!contratoId) {
      return;
    }
    const contrato = await tx
      .selectFrom("contratos")
      .select(["id", "imovel_id"])
      .where("id", "=", contratoId)
      .where("deletado_em", "is", null)
      .executeTakeFirst();
    if (!contrato) {
      throw new DominioErro("NAO_ENCONTRADO", "Contrato não encontrado");
    }
    if (contrato.imovel_id !== imovelId) {
      throw new DominioErro(
        "REGRA_NEGOCIO",
        "Contrato informado pertence a outro imóvel e não pode ser vinculado ao seguro",
      );
    }
  }

  async listar(filtro: FiltroSegurosInput) {
    return this.repo.listar(filtro);
  }

  async buscarPorId(id: number): Promise<SeguroDto> {
    const seguro = await this.repo.buscarPorId(id);
    if (!seguro) {
      throw new DominioErro("NAO_ENCONTRADO", "Apólice de seguro não encontrada");
    }
    return seguro;
  }

  async listarAVencer(dias = 30) {
    const hojeIso = dataHojeSaoPaulo(this.relogio.agora());
    const limiteIso = somarDias(hojeIso, dias);
    const dados = await this.repo.listarAVencer(hojeIso, limiteIso);
    return {
      referencia: hojeIso,
      ate: limiteIso,
      dias,
      dados,
      total: dados.length,
    };
  }

  async criar(dados: CriarSeguroInput, ator: AtorComercial = {}): Promise<SeguroDto> {
    const db = this.repo.exigirBanco();
    const hojeIso = dataHojeSaoPaulo(this.relogio.agora());
    const estadoInicial = calcularEstadoVigencia(dados.vigencia_fim, hojeIso);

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
      const codigo = await gerarProximoCodigo(tx, "SE");

      const inserido = await tx
        .insertInto("seguros")
        .values({
          codigo,
          imovel_id: dados.imovel_id,
          contrato_id: dados.contrato_id ?? null,
          seguradora: dados.seguradora,
          apolice: dados.apolice,
          vigencia_inicio: dados.vigencia_inicio,
          vigencia_fim: dados.vigencia_fim,
          cobertura_centavos: BigInt(dados.cobertura_centavos),
          premio_centavos: BigInt(dados.premio_centavos),
          estado: estadoInicial,
          alerta_enviado_em: null,
          motivo_cancelamento: null,
          observacoes: dados.observacoes ?? null,
          criado_por: ator.usuarioId ?? null,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      const ficha = await this.repo.buscarPorId(inserido.id, tx);
      if (!ficha) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao carregar apólice criada");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "seguro",
        entidadeId: String(ficha.id),
        depois: { codigo: ficha.codigo, apolice: ficha.apolice, imovel_id: ficha.imovel_id },
      });

      return ficha;
    });
  }

  async atualizar(
    id: number,
    dados: AtualizarSeguroInput,
    ator: AtorComercial = {},
  ): Promise<SeguroDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();
    const hojeIso = dataHojeSaoPaulo(agora);

    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Apólice de seguro não encontrada");
      }
      if (atual.estado === "cancelado") {
        throw new DominioErro("REGRA_NEGOCIO", "Apólice cancelada não pode ser editada");
      }
      if (dados.contrato_id !== undefined) {
        await this.validarContratoDoImovel(tx, dados.contrato_id, atual.imovel_id);
      }

      const inicio = dados.vigencia_inicio ?? atual.vigencia_inicio;
      const fim = dados.vigencia_fim ?? atual.vigencia_fim;
      if (fim <= inicio) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Vigência final deve ser posterior à vigência inicial",
        );
      }

      const res = await tx
        .updateTable("seguros")
        .set({
          ...(dados.contrato_id !== undefined ? { contrato_id: dados.contrato_id } : {}),
          ...(dados.seguradora !== undefined ? { seguradora: dados.seguradora } : {}),
          ...(dados.apolice !== undefined ? { apolice: dados.apolice } : {}),
          ...(dados.vigencia_inicio !== undefined
            ? { vigencia_inicio: dados.vigencia_inicio }
            : {}),
          ...(dados.vigencia_fim !== undefined ? { vigencia_fim: dados.vigencia_fim } : {}),
          ...(dados.cobertura_centavos !== undefined
            ? { cobertura_centavos: BigInt(dados.cobertura_centavos) }
            : {}),
          ...(dados.premio_centavos !== undefined
            ? { premio_centavos: BigInt(dados.premio_centavos) }
            : {}),
          ...(dados.observacoes !== undefined ? { observacoes: dados.observacoes } : {}),
          estado: calcularEstadoVigencia(fim, hojeIso),
          atualizado_em: agora,
        })
        .where("id", "=", id)
        .where("versao", "=", dados.versao)
        .returning("id")
        .executeTakeFirst();

      if (!res) {
        throw new DominioErro("CONFLITO_VERSAO", "Apólice alterada por outro usuário");
      }

      const ficha = await this.repo.buscarPorId(id, tx);
      if (!ficha) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao recarregar apólice");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "seguro",
        entidadeId: String(id),
        antes: { versao: atual.versao },
        depois: { versao: ficha.versao, estado: ficha.estado },
      });

      return ficha;
    });
  }

  async remover(id: number, ator: AtorComercial = {}): Promise<void> {
    const db = this.repo.exigirBanco();
    await db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Apólice de seguro não encontrada");
      }
      await marcarComoDeletado(tx, "seguros", id);
      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "apagar",
        entidade: "seguro",
        entidadeId: String(id),
        antes: { codigo: atual.codigo },
      });
    });
  }

  async registrarSinistro(
    id: number,
    dados: CriarSinistroSeguroInput,
    ator: AtorComercial = {},
  ): Promise<SeguroDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const seg = await tx
        .selectFrom("seguros")
        .select(["id", "estado", "vigencia_inicio", "vigencia_fim"])
        .where("id", "=", id)
        .where("deletado_em", "is", null)
        .forUpdate()
        .executeTakeFirst();
      if (!seg) {
        throw new DominioErro("NAO_ENCONTRADO", "Apólice de seguro não encontrada");
      }
      if (seg.estado === "cancelado") {
        throw new DominioErro("REGRA_NEGOCIO", "Apólice cancelada não aceita abertura de sinistro");
      }
      if (dados.data_ocorrencia < seg.vigencia_inicio || dados.data_ocorrencia > seg.vigencia_fim) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Data da ocorrência (${dados.data_ocorrencia}) está fora da vigência da apólice (${seg.vigencia_inicio} a ${seg.vigencia_fim})`,
        );
      }

      const qtd = await tx
        .selectFrom("seguro_sinistros")
        .select(sql<number>`count(*)::int`.as("total"))
        .where("seguro_id", "=", id)
        .executeTakeFirst();
      const numero = dados.numero ?? `SIN-${id}-${(qtd?.total ?? 0) + 1}`;

      await tx
        .insertInto("seguro_sinistros")
        .values({
          seguro_id: id,
          numero,
          data_ocorrencia: dados.data_ocorrencia,
          descricao: dados.descricao,
          valor_reclamado_centavos: BigInt(dados.valor_reclamado_centavos),
          valor_indenizado_centavos: null,
          estado: "aberto",
          criado_por: ator.usuarioId ?? null,
        })
        .execute();

      const ficha = await this.repo.buscarPorId(id, tx);
      if (!ficha) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao recarregar apólice após sinistro");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "seguro",
        entidadeId: String(id),
        depois: { sinistro_numero: numero, data_ocorrencia: dados.data_ocorrencia },
      });

      return ficha;
    });
  }

  async renovar(
    id: number,
    dados: RenovarSeguroInput,
    ator: AtorComercial = {},
  ): Promise<SeguroDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();
    const hojeIso = dataHojeSaoPaulo(agora);

    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Apólice de seguro não encontrada");
      }
      if (atual.estado === "cancelado") {
        throw new DominioErro("REGRA_NEGOCIO", "Não é possível renovar apólice cancelada");
      }

      await tx
        .updateTable("seguros")
        .set({
          vigencia_inicio: dados.vigencia_inicio,
          vigencia_fim: dados.vigencia_fim,
          ...(dados.apolice !== undefined ? { apolice: dados.apolice } : {}),
          ...(dados.seguradora !== undefined ? { seguradora: dados.seguradora } : {}),
          ...(dados.cobertura_centavos !== undefined
            ? { cobertura_centavos: BigInt(dados.cobertura_centavos) }
            : {}),
          ...(dados.premio_centavos !== undefined
            ? { premio_centavos: BigInt(dados.premio_centavos) }
            : {}),
          estado: calcularEstadoVigencia(dados.vigencia_fim, hojeIso),
          alerta_enviado_em: null,
          atualizado_em: agora,
        })
        .where("id", "=", id)
        .execute();

      const ficha = await this.repo.buscarPorId(id, tx);
      if (!ficha) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao carregar apólice renovada");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "seguro",
        entidadeId: String(id),
        antes: { apolice: atual.apolice, vigencia_fim: atual.vigencia_fim },
        depois: { apolice: ficha.apolice, vigencia_fim: ficha.vigencia_fim },
      });

      return ficha;
    });
  }

  async cancelar(
    id: number,
    dados: CancelarSeguroInput,
    ator: AtorComercial = {},
  ): Promise<SeguroDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Apólice de seguro não encontrada");
      }
      if (atual.estado === "cancelado") {
        throw new DominioErro("REGRA_NEGOCIO", "Apólice já está cancelada");
      }

      await tx
        .updateTable("seguros")
        .set({
          estado: "cancelado",
          motivo_cancelamento: dados.motivo ?? null,
          atualizado_em: agora,
        })
        .where("id", "=", id)
        .execute();

      const ficha = await this.repo.buscarPorId(id, tx);
      if (!ficha) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao carregar apólice cancelada");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "seguro",
        entidadeId: String(id),
        antes: { estado: atual.estado },
        depois: { estado: "cancelado", motivo: dados.motivo ?? null },
      });

      return ficha;
    });
  }
}
