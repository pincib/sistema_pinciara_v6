import { Inject, Injectable } from "@nestjs/common";
import {
  type AbrirCicloBimestralInput,
  type AtualizarCicloBimestralInput,
  COLUNAS_ATUALIZACAO_BIMESTRAL,
  type ColunaAtualizacaoBimestral,
  type DefinirEtiquetaProprietarioInput,
  DominioErro,
  dataHojeSaoPaulo,
  diferencaDias,
  type MoverCartaoBimestralInput,
  type QueryWhatsappLeadInput,
  somarDias,
} from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { ModelosMensagemService } from "../comercial/modelos-mensagem.service.js";
import { montarLinkWaMe, renderizarModeloMensagem } from "../comercial/whatsapp.js";
import { type AtorAuditoria, AuditoriaService } from "../nucleo/auditoria/auditoria.service.js";
import { ModulosRegistryService } from "../nucleo/modulos.registry.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";
import { RELOGIO_TOKEN, type Relogio } from "../shared-kernel/relogio.js";

function normalizarDataIso(val: unknown): string {
  if (val instanceof Date) {
    return val.toISOString().slice(0, 10);
  }
  return String(val).slice(0, 10);
}

function formatarCiclo(
  row: {
    id: number;
    inicio: string;
    duracao_dias: number;
    estado: "aberto" | "encerrado";
    encerrado_em: Date | null;
    criado_em: Date;
  },
  hojeIso: string,
) {
  const inicioIso = normalizarDataIso(row.inicio);
  const fimPrevisto = somarDias(inicioIso, row.duracao_dias);
  const diasRestantes = diferencaDias(hojeIso, fimPrevisto);
  return {
    id: row.id,
    inicio: inicioIso,
    duracao_dias: row.duracao_dias,
    fim_previsto: fimPrevisto,
    estado: row.estado,
    dias_restantes: Math.max(diasRestantes, 0),
    vencido: hojeIso >= fimPrevisto,
    encerrado_em: row.encerrado_em ? row.encerrado_em.toISOString() : null,
    criado_em: row.criado_em.toISOString(),
  };
}

@Injectable()
export class AtualizacaoBimestralService {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
    @Inject(ModelosMensagemService) private readonly modelos: ModelosMensagemService,
    @Inject(ModulosRegistryService) private readonly modulos: ModulosRegistryService,
  ) {}

  private exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new DominioErro("ERRO_INTERNO", "Banco de dados indisponível");
    }
    return this.db;
  }

  private async abrirCicloNaTx(
    tx: Transaction<BancoDados>,
    duracaoSolicitada: number | undefined,
    ator: AtorAuditoria,
    agora: Date,
  ): Promise<{ cicloId: number; duracaoDias: number; cartoesCriados: number }> {
    await sql`SELECT pg_advisory_xact_lock(hashtext('negocios_ciclos'))`.execute(tx);

    const ultimoCiclo = await tx
      .selectFrom("negocios_ciclos")
      .select(["id", "duracao_dias", "estado"])
      .orderBy("id", "desc")
      .limit(1)
      .executeTakeFirst();

    await tx
      .updateTable("negocios_ciclos")
      .set({ estado: "encerrado", encerrado_em: agora })
      .where("estado", "=", "aberto")
      .execute();

    const duracaoDias = duracaoSolicitada ?? ultimoCiclo?.duracao_dias ?? 60;
    const hojeIso = dataHojeSaoPaulo(agora);

    const novoCiclo = await tx
      .insertInto("negocios_ciclos")
      .values({
        inicio: hojeIso,
        duracao_dias: duracaoDias,
        estado: "aberto",
        encerrado_em: null,
        criado_por: ator.usuarioId ?? null,
        criado_em: agora,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    // Proprietários ativos, não pendentes e com pelo menos 1 imóvel ativo e não pendente
    const proprietariosElegiveis = await tx
      .selectFrom("pessoas as p")
      .innerJoin("pessoa_papeis as pp", "pp.pessoa_id", "p.id")
      .innerJoin("imovel_proprietarios as ip", "ip.pessoa_id", "p.id")
      .innerJoin("imoveis as im", "im.id", "ip.imovel_id")
      .select(["p.id", "p.telefone"])
      .where("pp.papel", "=", "proprietario")
      .where("p.pendente", "=", false)
      .where("p.deletado_em", "is", null)
      .where("ip.ativo", "=", true)
      .where("im.ativo", "=", true)
      .where("im.pendente", "=", false)
      .where("im.deletado_em", "is", null)
      .distinct()
      .orderBy("p.id", "asc")
      .execute();

    let cartoesCriados = 0;
    if (proprietariosElegiveis.length > 0) {
      const propIds = proprietariosElegiveis.map((p) => p.id);
      const mapaTelefone = new Map<number, string | null>(
        proprietariosElegiveis.map((p) => [p.id, p.telefone]),
      );
      const historicoRecente = await tx
        .selectFrom("negocios_cartoes")
        .select(["proprietario_pessoa_id", "ultimo_contato_em", "ultimo_atualizado_em"])
        .where("proprietario_pessoa_id", "in", propIds)
        .orderBy("id", "desc")
        .execute();

      const mapaDatas = new Map<
        number,
        { ultimoContato: Date | null; ultimoAtualizado: Date | null }
      >();
      for (const h of historicoRecente) {
        if (!mapaDatas.has(h.proprietario_pessoa_id)) {
          mapaDatas.set(h.proprietario_pessoa_id, {
            ultimoContato: h.ultimo_contato_em,
            ultimoAtualizado: h.ultimo_atualizado_em,
          });
        }
      }

      await tx
        .insertInto("negocios_cartoes")
        .values(
          propIds.map((pid) => {
            const anterior = mapaDatas.get(pid);
            const temTelefone = Boolean(mapaTelefone.get(pid)?.trim());
            return {
              ciclo_id: novoCiclo.id,
              proprietario_pessoa_id: pid,
              coluna: (temTelefone ? "atualizar" : "invalido") as ColunaAtualizacaoBimestral,
              ultimo_contato_em: anterior?.ultimoContato ?? null,
              ultimo_atualizado_em: anterior?.ultimoAtualizado ?? null,
              criado_em: agora,
              atualizado_em: agora,
            };
          }),
        )
        .execute();
      cartoesCriados = propIds.length;
    }

    await this.auditoria.registrar(tx, {
      usuarioId: ator.usuarioId ?? null,
      ip: ator.ip ?? null,
      acao: "criar",
      entidade: "negocios_ciclos",
      entidadeId: String(novoCiclo.id),
      antes: null,
      depois: { id: novoCiclo.id, inicio: hojeIso, duracao_dias: duracaoDias, cartoesCriados },
    });

    return { cicloId: novoCiclo.id, duracaoDias, cartoesCriados };
  }

  async obterCiclo() {
    const db = this.exigirBanco();
    const hojeIso = dataHojeSaoPaulo(this.relogio.agora());
    const linhas = await db
      .selectFrom("negocios_ciclos")
      .selectAll()
      .orderBy("id", "desc")
      .execute();
    const atual = linhas.find((l) => l.estado === "aberto") ?? null;
    const historico = linhas.filter((l) => l.estado === "encerrado");
    return {
      atual: atual ? formatarCiclo(atual, hojeIso) : null,
      historico: historico.map((h) => formatarCiclo(h, hojeIso)),
    };
  }

  async obterQuadro() {
    const db = this.exigirBanco();
    const hojeIso = dataHojeSaoPaulo(this.relogio.agora());
    const cicloAberto = await db
      .selectFrom("negocios_ciclos")
      .selectAll()
      .where("estado", "=", "aberto")
      .executeTakeFirst();

    const vazio = () => ({
      ciclo: null,
      colunas: { atualizar: [], contatado: [], atualizado: [], retirado: [], invalido: [] },
      contadores: { atualizar: 0, contatado: 0, atualizado: 0, retirado: 0, invalido: 0 },
      progresso: { concluidos: 0, total: 0, percentual_pb: 0 },
    });

    if (!cicloAberto) {
      return vazio();
    }

    const cartoes = await db
      .selectFrom("negocios_cartoes as c")
      .innerJoin("pessoas as p", "p.id", "c.proprietario_pessoa_id")
      .leftJoin("negocios_etiquetas as e", "e.proprietario_pessoa_id", "c.proprietario_pessoa_id")
      .select([
        "e.cor as etiqueta_cor",
        "e.texto as etiqueta_texto",
        "c.id",
        "c.ciclo_id",
        "c.proprietario_pessoa_id",
        "c.coluna",
        "c.ultimo_contato_em",
        "c.ultimo_atualizado_em",
        "c.versao",
        "p.codigo as proprietario_codigo",
        "p.nome as proprietario_nome",
        "p.telefone as proprietario_telefone",
      ])
      .where("c.ciclo_id", "=", cicloAberto.id)
      .where("p.deletado_em", "is", null)
      .orderBy("p.nome", "asc")
      .execute();

    const propIds = cartoes.map((c) => c.proprietario_pessoa_id);
    const mapaImoveis = new Map<
      number,
      {
        ativos: { id: number; codigo: string; logradouro: string; numero: string }[];
        inativos: { id: number; codigo: string; logradouro: string; numero: string }[];
      }
    >();

    if (propIds.length > 0) {
      const imoveisProp = await db
        .selectFrom("imovel_proprietarios as ip")
        .innerJoin("imoveis as im", "im.id", "ip.imovel_id")
        .select(["ip.pessoa_id", "im.id", "im.codigo", "im.logradouro", "im.numero", "im.ativo"])
        .where("ip.pessoa_id", "in", propIds)
        .where("ip.ativo", "=", true)
        .where("im.deletado_em", "is", null)
        .orderBy("im.id", "asc")
        .execute();

      for (const row of imoveisProp) {
        const atual = mapaImoveis.get(row.pessoa_id) ?? { ativos: [], inativos: [] };
        (row.ativo ? atual.ativos : atual.inativos).push({
          id: row.id,
          codigo: row.codigo,
          logradouro: row.logradouro,
          numero: row.numero,
        });
        mapaImoveis.set(row.pessoa_id, atual);
      }
    }

    const colunas: Record<ColunaAtualizacaoBimestral, unknown[]> = {
      atualizar: [],
      contatado: [],
      atualizado: [],
      retirado: [],
      invalido: [],
    };
    const contadores: Record<ColunaAtualizacaoBimestral, number> = {
      atualizar: 0,
      contatado: 0,
      atualizado: 0,
      retirado: 0,
      invalido: 0,
    };

    for (const c of cartoes) {
      // Coluna criada por migração mais nova que este código (janela de deploy): ignora o cartão.
      if (!Object.hasOwn(colunas, c.coluna)) continue;
      const infoIm = mapaImoveis.get(c.proprietario_pessoa_id) ?? { ativos: [], inativos: [] };
      const item = {
        id: c.id,
        ciclo_id: c.ciclo_id,
        proprietario_pessoa_id: c.proprietario_pessoa_id,
        proprietario_codigo: c.proprietario_codigo,
        proprietario_nome: c.proprietario_nome,
        proprietario_telefone: c.proprietario_telefone,
        etiqueta: c.etiqueta_cor ? { cor: c.etiqueta_cor, texto: c.etiqueta_texto ?? "" } : null,
        coluna: c.coluna,
        ultimo_contato_em: c.ultimo_contato_em ? c.ultimo_contato_em.toISOString() : null,
        ultimo_atualizado_em: c.ultimo_atualizado_em ? c.ultimo_atualizado_em.toISOString() : null,
        versao: c.versao,
        total_imoveis_ativos: infoIm.ativos.length,
        imoveis_ativos: infoIm.ativos,
        imoveis_inativos: infoIm.inativos,
      };
      colunas[c.coluna].push(item);
      contadores[c.coluna] += 1;
    }

    const total = Object.values(contadores).reduce((a, b) => a + b, 0);
    const concluidos = contadores.atualizado;
    const percentualPb =
      total > 0
        ? Number.parseInt(((BigInt(concluidos) * 10000n) / BigInt(total)).toString(), 10)
        : 0;

    return {
      ciclo: formatarCiclo(cicloAberto, hojeIso),
      colunas,
      contadores,
      progresso: { concluidos, total, percentual_pb: percentualPb },
    };
  }

  async abrirCicloManual(input: AbrirCicloBimestralInput, ator: AtorAuditoria = {}) {
    const db = this.exigirBanco();
    const agora = this.relogio.agora();
    return db.transaction().execute(async (tx) => {
      const res = await this.abrirCicloNaTx(tx, input.duracao_dias, ator, agora);
      const ciclo = await tx
        .selectFrom("negocios_ciclos")
        .selectAll()
        .where("id", "=", res.cicloId)
        .executeTakeFirstOrThrow();
      return {
        ...formatarCiclo(ciclo, dataHojeSaoPaulo(agora)),
        cartoes_criados: res.cartoesCriados,
      };
    });
  }

  async atualizarDuracaoCiclo(input: AtualizarCicloBimestralInput, ator: AtorAuditoria = {}) {
    const db = this.exigirBanco();
    const agora = this.relogio.agora();
    return db.transaction().execute(async (tx) => {
      const cicloAberto = await tx
        .selectFrom("negocios_ciclos")
        .selectAll()
        .where("estado", "=", "aberto")
        .forUpdate()
        .executeTakeFirst();

      if (!cicloAberto) {
        throw new DominioErro("REGRA_NEGOCIO", "Não há ciclo bimestral aberto para configurar");
      }

      const atualizado = await tx
        .updateTable("negocios_ciclos")
        .set({ duracao_dias: input.duracao_dias })
        .where("id", "=", cicloAberto.id)
        .returningAll()
        .executeTakeFirstOrThrow();

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "negocios_ciclos",
        entidadeId: String(atualizado.id),
        antes: { duracao_dias: cicloAberto.duracao_dias },
        depois: { duracao_dias: atualizado.duracao_dias },
      });

      return formatarCiclo(atualizado, dataHojeSaoPaulo(agora));
    });
  }

  async executarJobCron() {
    const db = this.exigirBanco();
    const agora = this.relogio.agora();
    const hojeIso = dataHojeSaoPaulo(agora);

    const execucao = await db
      .insertInto("jobs_execucoes")
      .values({ nome: "ciclo-bimestral", iniciado_em: agora })
      .returning("id")
      .executeTakeFirstOrThrow();

    try {
      const resultado = await db.transaction().execute(async (tx) => {
        const aberto = await tx
          .selectFrom("negocios_ciclos")
          .selectAll()
          .where("estado", "=", "aberto")
          .forUpdate()
          .executeTakeFirst();

        if (aberto) {
          const fimPrevisto = somarDias(normalizarDataIso(aberto.inicio), aberto.duracao_dias);
          if (hojeIso < fimPrevisto) {
            return {
              novo_ciclo_aberto: false,
              ciclo_id: aberto.id,
              duracao_dias: aberto.duracao_dias,
              cartoes_criados: 0,
            };
          }
        }

        const novo = await this.abrirCicloNaTx(tx, undefined, {}, agora);
        return {
          novo_ciclo_aberto: true,
          ciclo_id: novo.cicloId,
          duracao_dias: novo.duracaoDias,
          cartoes_criados: novo.cartoesCriados,
        };
      });

      await db
        .updateTable("jobs_execucoes")
        .set({ terminado_em: this.relogio.agora(), resultado })
        .where("id", "=", execucao.id)
        .execute();

      return resultado;
    } catch (err) {
      await db
        .updateTable("jobs_execucoes")
        .set({
          terminado_em: this.relogio.agora(),
          erro: err instanceof Error ? err.message : String(err),
        })
        .where("id", "=", execucao.id)
        .execute();
      throw err;
    }
  }

  async moverCartao(cartaoId: number, input: MoverCartaoBimestralInput, ator: AtorAuditoria = {}) {
    if (!COLUNAS_ATUALIZACAO_BIMESTRAL.includes(input.coluna)) {
      throw new DominioErro("VALIDACAO", "Coluna de atualização bimestral inválida");
    }

    const db = this.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const cartao = await tx
        .selectFrom("negocios_cartoes")
        .selectAll()
        .where("id", "=", cartaoId)
        .forUpdate()
        .executeTakeFirst();

      if (!cartao) {
        throw new DominioErro("NAO_ENCONTRADO", "Cartão de atualização bimestral não encontrado");
      }

      const ciclo = await tx
        .selectFrom("negocios_ciclos")
        .select("estado")
        .where("id", "=", cartao.ciclo_id)
        .executeTakeFirstOrThrow();

      if (ciclo.estado !== "aberto") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Não é possível mover cartões de um ciclo encerrado",
        );
      }

      if (cartao.versao !== input.versao) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Cartão foi alterado por outro usuário; recarregue o quadro",
        );
      }

      let imoveisInativados = 0;

      if (input.coluna === "retirado") {
        if (input.confirmado !== true) {
          throw new DominioErro(
            "REGRA_NEGOCIO",
            "Mover proprietário para retirado exige confirmação explícita",
          );
        }

        const imoveisProp = await tx
          .selectFrom("imovel_proprietarios as ip")
          .innerJoin("imoveis as im", "im.id", "ip.imovel_id")
          .select(["im.id", "im.ativo"])
          .where("ip.pessoa_id", "=", cartao.proprietario_pessoa_id)
          .where("ip.ativo", "=", true)
          .where("im.deletado_em", "is", null)
          .forUpdate("im")
          .execute();

        const imovelIds = imoveisProp.map((i) => i.id);
        if (imovelIds.length > 0) {
          if (await this.modulos.estaAtivo("contratos")) {
            const contratoAtivo = await tx
              .selectFrom("contratos")
              .select("id")
              .where("imovel_id", "in", imovelIds)
              .where("status", "in", ["ativo", "em_renovacao"])
              .where("deletado_em", "is", null)
              .limit(1)
              .executeTakeFirst();

            if (contratoAtivo) {
              throw new DominioErro(
                "REGRA_NEGOCIO",
                "IMOVEL_COM_CONTRATO_ATIVO: proprietário possui imóvel com contrato ativo",
              );
            }
          }

          const idsParaInativar = imoveisProp.filter((i) => i.ativo).map((i) => i.id);
          if (idsParaInativar.length > 0) {
            await tx
              .updateTable("imoveis")
              .set({ ativo: false, inativado_em: agora, atualizado_em: agora })
              .where("id", "in", idsParaInativar)
              .execute();
            for (const imovelId of idsParaInativar) {
              await this.auditoria.registrar(tx, {
                usuarioId: ator.usuarioId ?? null,
                ip: ator.ip ?? null,
                acao: "alterar",
                entidade: "imoveis",
                entidadeId: imovelId,
                antes: { ativo: true },
                depois: { ativo: false, motivo: "retirado_atualizacao_bimestral" },
              });
            }
            imoveisInativados = idsParaInativar.length;
          }
        }
      }

      const patch: {
        coluna: ColunaAtualizacaoBimestral;
        atualizado_em: Date;
        ultimo_contato_em?: Date;
        ultimo_atualizado_em?: Date;
      } = {
        coluna: input.coluna,
        atualizado_em: agora,
      };
      if (input.coluna === "contatado") {
        patch.ultimo_contato_em = agora;
      } else if (input.coluna === "atualizado") {
        patch.ultimo_atualizado_em = agora;
      }

      const atualizado = await tx
        .updateTable("negocios_cartoes")
        .set(patch)
        .where("id", "=", cartaoId)
        .returningAll()
        .executeTakeFirstOrThrow();

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "negocios_cartoes",
        entidadeId: String(cartaoId),
        antes: { coluna: cartao.coluna, versao: cartao.versao },
        depois: { coluna: atualizado.coluna, versao: atualizado.versao, imoveisInativados },
      });

      return {
        id: atualizado.id,
        ciclo_id: atualizado.ciclo_id,
        proprietario_pessoa_id: atualizado.proprietario_pessoa_id,
        coluna: atualizado.coluna,
        ultimo_contato_em: atualizado.ultimo_contato_em
          ? atualizado.ultimo_contato_em.toISOString()
          : null,
        ultimo_atualizado_em: atualizado.ultimo_atualizado_em
          ? atualizado.ultimo_atualizado_em.toISOString()
          : null,
        versao: atualizado.versao,
        imoveis_inativados: imoveisInativados,
      };
    });
  }

  async definirEtiquetaProprietario(
    proprietarioPessoaId: number,
    input: DefinirEtiquetaProprietarioInput,
    ator: AtorAuditoria = {},
  ) {
    const db = this.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const pessoa = await tx
        .selectFrom("pessoas")
        .select("id")
        .where("id", "=", proprietarioPessoaId)
        .where("deletado_em", "is", null)
        .executeTakeFirst();
      if (!pessoa) {
        throw new DominioErro("NAO_ENCONTRADO", "Proprietário não encontrado");
      }

      const antes = await tx
        .selectFrom("negocios_etiquetas")
        .select(["cor", "texto"])
        .where("proprietario_pessoa_id", "=", proprietarioPessoaId)
        .executeTakeFirst();

      const depois = input.cor ? { cor: input.cor, texto: input.texto } : null;
      if (depois) {
        await tx
          .insertInto("negocios_etiquetas")
          .values({ proprietario_pessoa_id: proprietarioPessoaId, ...depois })
          .onConflict((oc) =>
            oc
              .column("proprietario_pessoa_id")
              .doUpdateSet({ ...depois, atualizado_em: this.relogio.agora() }),
          )
          .execute();
      } else {
        await tx
          .deleteFrom("negocios_etiquetas")
          .where("proprietario_pessoa_id", "=", proprietarioPessoaId)
          .execute();
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "negocios_etiquetas",
        entidadeId: String(proprietarioPessoaId),
        antes: antes ?? null,
        depois,
      });

      return { proprietario_pessoa_id: proprietarioPessoaId, etiqueta: depois };
    });
  }

  async reativarImovelProprietario(
    proprietarioPessoaId: number,
    imovelId: number,
    ator: AtorAuditoria = {},
  ) {
    const db = this.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const vinculo = await tx
        .selectFrom("imovel_proprietarios as ip")
        .innerJoin("imoveis as im", "im.id", "ip.imovel_id")
        .select(["im.id", "im.codigo", "im.ativo"])
        .where("ip.pessoa_id", "=", proprietarioPessoaId)
        .where("ip.imovel_id", "=", imovelId)
        .where("ip.ativo", "=", true)
        .where("im.deletado_em", "is", null)
        .forUpdate("im")
        .executeTakeFirst();

      if (!vinculo) {
        throw new DominioErro("NAO_ENCONTRADO", "Imóvel do proprietário não encontrado");
      }

      if (vinculo.ativo) {
        throw new DominioErro("REGRA_NEGOCIO", "Imóvel já está ativo");
      }

      await tx
        .updateTable("imoveis")
        .set({ ativo: true, inativado_em: null, atualizado_em: agora })
        .where("id", "=", imovelId)
        .execute();

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "imoveis",
        entidadeId: String(imovelId),
        antes: { ativo: false },
        depois: { ativo: true, motivo: "reativacao_atualizacao_bimestral" },
      });

      return { id: vinculo.id, codigo: vinculo.codigo, ativo: true };
    });
  }

  async gerarWhatsappProprietario(proprietarioPessoaId: number, query: QueryWhatsappLeadInput) {
    const db = this.exigirBanco();
    const prop = await db
      .selectFrom("pessoas as p")
      .innerJoin("pessoa_papeis as pp", "pp.pessoa_id", "p.id")
      .select(["p.id", "p.nome", "p.telefone"])
      .where("p.id", "=", proprietarioPessoaId)
      .where("pp.papel", "=", "proprietario")
      .where("p.deletado_em", "is", null)
      .executeTakeFirst();

    if (!prop) {
      throw new DominioErro("NAO_ENCONTRADO", "Proprietário não encontrado");
    }
    if (!prop.telefone) {
      throw new DominioErro("REGRA_NEGOCIO", "Proprietário não possui telefone cadastrado");
    }

    const mensagem =
      query.texto !== undefined
        ? query.texto
        : renderizarModeloMensagem(
            (await this.modelos.obterModelo("atualizacao_bimestral")).texto,
            { nome: prop.nome },
          );

    const ddi = query.ddi ?? "55";
    const link = montarLinkWaMe({
      telefone: prop.telefone,
      mensagem,
      ddd: query.ddd,
      ddi,
    });

    return {
      proprietario_pessoa_id: prop.id,
      ddi_aplicado: ddi,
      ddd_aplicado: query.ddd ?? null,
      ...link,
    };
  }

  async registrarContatoWhatsapp(proprietarioPessoaId: number, ator: AtorAuditoria = {}) {
    const db = this.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const cartao = await tx
        .selectFrom("negocios_cartoes as nc")
        .innerJoin("negocios_ciclos as c", "c.id", "nc.ciclo_id")
        .select(["nc.id", "nc.coluna", "nc.versao", "nc.ciclo_id"])
        .where("c.estado", "=", "aberto")
        .where("nc.proprietario_pessoa_id", "=", proprietarioPessoaId)
        .forUpdate("nc")
        .executeTakeFirst();

      if (!cartao) {
        throw new DominioErro(
          "NAO_ENCONTRADO",
          "Cartão do proprietário no ciclo aberto não encontrado",
        );
      }

      const contato = await tx
        .insertInto("negocios_contatos")
        .values({
          cartao_id: cartao.id,
          canal: "whatsapp",
          usuario_id: ator.usuarioId ?? null,
          criado_em: agora,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "negocios_contatos",
        entidadeId: String(contato.id),
        antes: null,
        depois: {
          cartao_id: cartao.id,
          canal: "whatsapp",
          proprietario_pessoa_id: proprietarioPessoaId,
        },
      });

      return {
        contato: {
          id: contato.id,
          cartao_id: contato.cartao_id,
          canal: contato.canal,
          usuario_id: contato.usuario_id,
          criado_em: contato.criado_em.toISOString(),
        },
        sugestao_mover:
          cartao.coluna === "atualizar"
            ? {
                cartao_id: cartao.id,
                coluna_sugerida: "contatado" as const,
                versao_atual: cartao.versao,
              }
            : null,
      };
    });
  }
}
