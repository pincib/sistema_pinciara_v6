import { Inject, Injectable } from "@nestjs/common";
import {
  type AlterarStatusTrocaTitularidadeInput,
  type CriarTrocaTitularidadeInput,
  DominioErro,
  type EstadoTrocaTitularidade,
  type FiltroTrocasTitularidadeInput,
} from "@pinciara/shared";
import type { AtorComercial } from "../../comercial/lead.policy.js";
import { AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import { TrocasRepository, type TrocaTitularidadeDto } from "./trocas.repository.js";

const TRANSICOES_VALIDAS: Record<EstadoTrocaTitularidade, readonly EstadoTrocaTitularidade[]> = {
  pendente: ["em_andamento", "concluida", "indeferida"],
  em_andamento: ["concluida", "indeferida"],
  concluida: [],
  indeferida: [],
};

@Injectable()
export class TrocasService {
  constructor(
    @Inject(TrocasRepository) private readonly repo: TrocasRepository,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
  ) {}

  async listar(filtro: FiltroTrocasTitularidadeInput) {
    return this.repo.listar(filtro);
  }

  async criar(
    dados: CriarTrocaTitularidadeInput,
    ator: AtorComercial = {},
  ): Promise<TrocaTitularidadeDto> {
    const db = this.repo.exigirBanco();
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

      const contrato = await tx
        .selectFrom("contratos")
        .select(["id", "imovel_id"])
        .where("id", "=", dados.contrato_id)
        .where("deletado_em", "is", null)
        .executeTakeFirst();
      if (!contrato) {
        throw new DominioErro("NAO_ENCONTRADO", "Contrato não encontrado");
      }
      if (contrato.imovel_id !== dados.imovel_id) {
        throw new DominioErro("REGRA_NEGOCIO", "Contrato informado não pertence ao imóvel");
      }

      const inserida = await tx
        .insertInto("trocas_titularidade")
        .values({
          imovel_id: dados.imovel_id,
          contrato_id: dados.contrato_id,
          concessionaria: dados.concessionaria,
          protocolo: dados.protocolo ?? null,
          estado: "pendente",
          justificativa: null,
          observacoes: dados.observacoes ?? null,
          criado_por: ator.usuarioId ?? null,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      const ficha = await this.repo.buscarPorId(inserida.id, tx);
      if (!ficha) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao carregar troca de titularidade");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "troca_titularidade",
        entidadeId: String(ficha.id),
        depois: {
          imovel_id: ficha.imovel_id,
          contrato_id: ficha.contrato_id,
          concessionaria: ficha.concessionaria,
        },
      });

      return ficha;
    });
  }

  async alterarStatus(
    id: number,
    dados: AlterarStatusTrocaTitularidadeInput,
    ator: AtorComercial = {},
  ): Promise<TrocaTitularidadeDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const atual = await tx
        .selectFrom("trocas_titularidade")
        .select(["id", "estado", "protocolo"])
        .where("id", "=", id)
        .forUpdate()
        .executeTakeFirst();
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Troca de titularidade não encontrada");
      }

      const permitidos = TRANSICOES_VALIDAS[atual.estado];
      if (!permitidos.includes(dados.estado)) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Transição inválida de "${atual.estado}" para "${dados.estado}" na troca de titularidade`,
        );
      }

      if (
        dados.estado === "indeferida" &&
        (!dados.justificativa || dados.justificativa.length < 3)
      ) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Indeferimento exige justificativa com ao menos 3 caracteres",
        );
      }

      await tx
        .updateTable("trocas_titularidade")
        .set({
          estado: dados.estado,
          ...(dados.protocolo !== undefined ? { protocolo: dados.protocolo } : {}),
          ...(dados.justificativa !== undefined ? { justificativa: dados.justificativa } : {}),
          atualizado_em: agora,
        })
        .where("id", "=", id)
        .execute();

      const ficha = await this.repo.buscarPorId(id, tx);
      if (!ficha) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao carregar troca atualizada");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "troca_titularidade",
        entidadeId: String(id),
        antes: { estado: atual.estado },
        depois: { estado: ficha.estado, justificativa: ficha.justificativa },
      });

      return ficha;
    });
  }
}
