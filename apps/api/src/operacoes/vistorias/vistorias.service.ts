import { Inject, Injectable } from "@nestjs/common";
import {
  type AdicionarItensVistoriaInput,
  type AtualizarVistoriaInput,
  type ContestarVistoriaInput,
  type CriarVistoriaInput,
  DominioErro,
  dataHojeSaoPaulo,
  type EstadoItemVistoria,
  type FiltroVistoriasInput,
  somarDias,
} from "@pinciara/shared";
import { sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import type { AtorComercial } from "../../comercial/lead.policy.js";
import { AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import { gerarProximoCodigo } from "../../shared-kernel/sequencias.js";
import { marcarComoDeletado } from "../../shared-kernel/soft-delete.js";
import { type VistoriaDto, VistoriasRepository } from "./vistorias.repository.js";

const PRAZO_CONTESTACAO_DIAS = 5;

const RANK_ESTADO_ITEM: Record<EstadoItemVistoria, number> = {
  faltante: 0,
  danificado: 1,
  ruim: 2,
  regular: 3,
  bom: 4,
  excelente: 5,
};

export interface ComparacaoItemVistoriaDto {
  comodo: string;
  item: string;
  estado_entrada: EstadoItemVistoria | null;
  estado_saida: EstadoItemVistoria | null;
  observacao_saida: string | null;
}

export interface ComparacaoVistoriasDto {
  entrada_id: number;
  saida_id: number;
  imovel_id: number;
  degradacoes: ComparacaoItemVistoriaDto[];
  faltantes: ComparacaoItemVistoriaDto[];
  sem_alteracao: ComparacaoItemVistoriaDto[];
  novos: ComparacaoItemVistoriaDto[];
}

@Injectable()
export class VistoriasService {
  constructor(
    @Inject(VistoriasRepository) private readonly repo: VistoriasRepository,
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
      throw new DominioErro("REGRA_NEGOCIO", "Contrato informado não pertence ao imóvel");
    }
  }

  async listar(filtro: FiltroVistoriasInput) {
    return this.repo.listar(filtro);
  }

  async buscarPorId(id: number): Promise<VistoriaDto> {
    const vistoria = await this.repo.buscarPorId(id);
    if (!vistoria) {
      throw new DominioErro("NAO_ENCONTRADO", "Vistoria não encontrada");
    }
    return vistoria;
  }

  async criar(dados: CriarVistoriaInput, ator: AtorComercial = {}): Promise<VistoriaDto> {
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

      if ((dados.tipo === "entrada" || dados.tipo === "saida") && !dados.contrato_id) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Vistoria de ${dados.tipo} exige contrato vinculado`,
        );
      }

      await this.validarContratoDoImovel(tx, dados.contrato_id, dados.imovel_id);
      const codigo = await gerarProximoCodigo(tx, "VT");

      const inserida = await tx
        .insertInto("vistorias")
        .values({
          codigo,
          imovel_id: dados.imovel_id,
          contrato_id: dados.contrato_id ?? null,
          tipo: dados.tipo,
          data: dados.data,
          laudo_emitido_em: null,
          prazo_contestacao_ate: null,
          estado: "rascunho",
          contestacao_texto: null,
          contestada_em: null,
          observacoes: dados.observacoes ?? null,
          criado_por: ator.usuarioId ?? null,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      const ficha = await this.repo.buscarPorId(inserida.id, tx);
      if (!ficha) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao carregar vistoria criada");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "vistoria",
        entidadeId: String(ficha.id),
        depois: { codigo: ficha.codigo, tipo: ficha.tipo, imovel_id: ficha.imovel_id },
      });

      return ficha;
    });
  }

  async atualizar(
    id: number,
    dados: AtualizarVistoriaInput,
    ator: AtorComercial = {},
  ): Promise<VistoriaDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Vistoria não encontrada");
      }
      if (atual.estado === "encerrada") {
        throw new DominioErro("REGRA_NEGOCIO", "Vistoria encerrada não pode ser alterada");
      }
      if (dados.contrato_id !== undefined) {
        if ((atual.tipo === "entrada" || atual.tipo === "saida") && dados.contrato_id === null) {
          throw new DominioErro(
            "REGRA_NEGOCIO",
            `Vistoria de ${atual.tipo} exige contrato vinculado`,
          );
        }
        await this.validarContratoDoImovel(tx, dados.contrato_id, atual.imovel_id);
      }

      const res = await tx
        .updateTable("vistorias")
        .set({
          ...(dados.data !== undefined ? { data: dados.data } : {}),
          ...(dados.contrato_id !== undefined ? { contrato_id: dados.contrato_id } : {}),
          ...(dados.estado !== undefined ? { estado: dados.estado } : {}),
          ...(dados.observacoes !== undefined ? { observacoes: dados.observacoes } : {}),
          atualizado_em: agora,
        })
        .where("id", "=", id)
        .where("versao", "=", dados.versao)
        .returning("id")
        .executeTakeFirst();

      if (!res) {
        throw new DominioErro("CONFLITO_VERSAO", "Vistoria alterada por outro usuário");
      }

      const ficha = await this.repo.buscarPorId(id, tx);
      if (!ficha) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao recarregar vistoria");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "vistoria",
        entidadeId: String(id),
        antes: { versao: atual.versao, estado: atual.estado },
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
        throw new DominioErro("NAO_ENCONTRADO", "Vistoria não encontrada");
      }
      await marcarComoDeletado(tx, "vistorias", id);
      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "apagar",
        entidade: "vistoria",
        entidadeId: String(id),
        antes: { codigo: atual.codigo },
      });
    });
  }

  async adicionarItens(
    id: number,
    dados: AdicionarItensVistoriaInput,
    ator: AtorComercial = {},
  ): Promise<VistoriaDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const atual = await tx
        .selectFrom("vistorias")
        .select(["id", "estado"])
        .where("id", "=", id)
        .where("deletado_em", "is", null)
        .forUpdate()
        .executeTakeFirst();
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Vistoria não encontrada");
      }
      if (atual.estado === "encerrada") {
        throw new DominioErro("REGRA_NEGOCIO", "Vistoria encerrada não aceita novos itens");
      }

      const todosAnexos = [...new Set(dados.itens.flatMap((it) => it.anexo_ids ?? []))];
      if (todosAnexos.length > 0) {
        const encontrados = await tx
          .selectFrom("anexos")
          .select("id")
          .where("id", "in", todosAnexos)
          .where("deletado_em", "is", null)
          .execute();
        if (encontrados.length !== todosAnexos.length) {
          throw new DominioErro("NAO_ENCONTRADO", "Anexo referenciado não encontrado");
        }
      }

      for (const it of dados.itens) {
        const anexoArray = sql<number[]>`${it.anexo_ids ?? []}::integer[]`;
        await sql`
          INSERT INTO public.vistoria_itens (
            vistoria_id, comodo, item, estado, observacao, anexo_ids, criado_por, atualizado_em
          ) VALUES (
            ${id}, ${it.comodo}, ${it.item}, ${it.estado}, ${it.observacao ?? null},
            ${anexoArray}, ${ator.usuarioId ?? null}, ${agora}
          )
          ON CONFLICT (vistoria_id, lower(trim(comodo)), lower(trim(item)))
          DO UPDATE SET
            comodo = EXCLUDED.comodo,
            item = EXCLUDED.item,
            estado = EXCLUDED.estado,
            observacao = EXCLUDED.observacao,
            anexo_ids = EXCLUDED.anexo_ids,
            atualizado_em = EXCLUDED.atualizado_em
        `.execute(tx);
      }

      const ficha = await this.repo.buscarPorId(id, tx);
      if (!ficha) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao carregar vistoria");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "vistoria",
        entidadeId: String(id),
        depois: { itens_adicionados: dados.itens.length },
      });

      return ficha;
    });
  }

  async emitir(id: number, ator: AtorComercial = {}): Promise<VistoriaDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();
    const dataEmissao = dataHojeSaoPaulo(agora);
    const prazoContestacaoAte = somarDias(dataEmissao, PRAZO_CONTESTACAO_DIAS);

    return db.transaction().execute(async (tx) => {
      const atual = await tx
        .selectFrom("vistorias")
        .select(["id", "estado"])
        .where("id", "=", id)
        .where("deletado_em", "is", null)
        .forUpdate()
        .executeTakeFirst();
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Vistoria não encontrada");
      }
      if (atual.estado !== "rascunho") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Laudo só pode ser emitido a partir do estado "rascunho" (atual: "${atual.estado}")`,
        );
      }

      await tx
        .updateTable("vistorias")
        .set({
          estado: "emitida",
          laudo_emitido_em: agora,
          prazo_contestacao_ate: prazoContestacaoAte,
          atualizado_em: agora,
        })
        .where("id", "=", id)
        .execute();

      const ficha = await this.repo.buscarPorId(id, tx);
      if (!ficha) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao carregar vistoria emitida");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "vistoria",
        entidadeId: String(id),
        antes: { estado: atual.estado },
        depois: { estado: "emitida", prazo_contestacao_ate: prazoContestacaoAte },
      });

      return ficha;
    });
  }

  async contestar(
    id: number,
    dados: ContestarVistoriaInput,
    ator: AtorComercial = {},
  ): Promise<VistoriaDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();
    const hoje = dataHojeSaoPaulo(agora);

    return db.transaction().execute(async (tx) => {
      const atual = await tx
        .selectFrom("vistorias")
        .select(["id", "estado", "prazo_contestacao_ate"])
        .where("id", "=", id)
        .where("deletado_em", "is", null)
        .forUpdate()
        .executeTakeFirst();
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Vistoria não encontrada");
      }
      if (atual.estado !== "emitida") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Vistoria precisa estar "emitida" para ser contestada (atual: "${atual.estado}")`,
        );
      }
      if (!atual.prazo_contestacao_ate || hoje > atual.prazo_contestacao_ate) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "PRAZO_CONTESTACAO_ENCERRADO: Prazo de 5 dias corridos para contestação encerrado",
        );
      }

      await tx
        .updateTable("vistorias")
        .set({
          estado: "contestada",
          contestacao_texto: dados.texto,
          contestada_em: agora,
          atualizado_em: agora,
        })
        .where("id", "=", id)
        .execute();

      const ficha = await this.repo.buscarPorId(id, tx);
      if (!ficha) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao carregar vistoria contestada");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "vistoria",
        entidadeId: String(id),
        antes: { estado: atual.estado },
        depois: { estado: "contestada", contestada_em: agora.toISOString() },
      });

      return ficha;
    });
  }

  async comparar(entradaId: number, saidaId: number): Promise<ComparacaoVistoriasDto> {
    const [entrada, saida] = await Promise.all([
      this.buscarPorId(entradaId),
      this.buscarPorId(saidaId),
    ]);

    if (entrada.imovel_id !== saida.imovel_id) {
      throw new DominioErro(
        "REGRA_NEGOCIO",
        "As vistorias comparadas devem pertencer ao mesmo imóvel",
      );
    }

    const chave = (comodo: string, item: string) =>
      `${comodo.trim().toLowerCase()}::${item.trim().toLowerCase()}`;

    const mapaSaida = new Map<string, (typeof saida.itens)[number]>();
    for (const it of saida.itens) {
      mapaSaida.set(chave(it.comodo, it.item), it);
    }

    const chavesEntrada = new Set<string>();
    const degradacoes: ComparacaoItemVistoriaDto[] = [];
    const faltantes: ComparacaoItemVistoriaDto[] = [];
    const sem_alteracao: ComparacaoItemVistoriaDto[] = [];

    for (const ent of entrada.itens) {
      const k = chave(ent.comodo, ent.item);
      chavesEntrada.add(k);
      const sai = mapaSaida.get(k);

      if (!sai || (sai.estado === "faltante" && ent.estado !== "faltante")) {
        faltantes.push({
          comodo: ent.comodo,
          item: ent.item,
          estado_entrada: ent.estado,
          estado_saida: sai ? sai.estado : null,
          observacao_saida: sai?.observacao ?? null,
        });
        continue;
      }

      if (RANK_ESTADO_ITEM[sai.estado] < RANK_ESTADO_ITEM[ent.estado]) {
        degradacoes.push({
          comodo: ent.comodo,
          item: ent.item,
          estado_entrada: ent.estado,
          estado_saida: sai.estado,
          observacao_saida: sai.observacao,
        });
        continue;
      }

      sem_alteracao.push({
        comodo: ent.comodo,
        item: ent.item,
        estado_entrada: ent.estado,
        estado_saida: sai.estado,
        observacao_saida: sai.observacao,
      });
    }

    const novos: ComparacaoItemVistoriaDto[] = [];
    for (const sai of saida.itens) {
      if (!chavesEntrada.has(chave(sai.comodo, sai.item))) {
        novos.push({
          comodo: sai.comodo,
          item: sai.item,
          estado_entrada: null,
          estado_saida: sai.estado,
          observacao_saida: sai.observacao,
        });
      }
    }

    return {
      entrada_id: entrada.id,
      saida_id: saida.id,
      imovel_id: entrada.imovel_id,
      degradacoes,
      faltantes,
      sem_alteracao,
      novos,
    };
  }
}
