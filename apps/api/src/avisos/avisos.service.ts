import { Inject, Injectable } from "@nestjs/common";
import {
  type AtualizarPreferenciasAvisosInput,
  DominioErro,
  dataHojeSaoPaulo,
  type FiltroAvisosInput,
  somarDias,
  type TipoAviso,
} from "@pinciara/shared";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { ModulosRegistryService } from "../nucleo/modulos.registry.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";
import { RELOGIO_TOKEN, type Relogio } from "../shared-kernel/relogio.js";

interface AvisoCandidato {
  usuario_id: number;
  tipo: TipoAviso;
  mensagem: string;
  link: string;
  origem_chave: string;
}

@Injectable()
export class AvisosService {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
    @Inject(ModulosRegistryService) private readonly modulos: ModulosRegistryService,
  ) {}

  private exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new DominioErro("ERRO_INTERNO", "Banco de dados indisponível");
    }
    return this.db;
  }

  async listarDoUsuario(usuarioId: number, filtro: FiltroAvisosInput) {
    const db = this.exigirBanco();
    const aplicar = <T extends ReturnType<typeof db.selectFrom<"avisos">>>(qb: T) => {
      let q = qb.where("usuario_id", "=", usuarioId) as T;
      if (filtro.lido === true) {
        q = q.where("lido_em", "is not", null) as T;
      } else if (filtro.lido === false) {
        q = q.where("lido_em", "is", null) as T;
      }
      return q;
    };

    const offset = (filtro.pagina - 1) * filtro.limite;
    const [contagem, naoLidos, linhas] = await Promise.all([
      aplicar(db.selectFrom("avisos"))
        .select(sql<number>`count(*)::int`.as("total"))
        .executeTakeFirst(),
      this.contarNaoLidos(usuarioId),
      aplicar(db.selectFrom("avisos"))
        .selectAll()
        .orderBy("criado_em", "desc")
        .orderBy("id", "desc")
        .limit(filtro.limite)
        .offset(offset)
        .execute(),
    ]);

    return {
      dados: linhas.map((a) => ({
        id: a.id,
        tipo: a.tipo,
        mensagem: a.mensagem,
        link: a.link,
        lido_em: a.lido_em ? a.lido_em.toISOString() : null,
        criado_em: a.criado_em.toISOString(),
        origem_chave: a.origem_chave,
      })),
      nao_lidos: naoLidos,
      pagina: filtro.pagina,
      limite: filtro.limite,
      total: contagem?.total ?? 0,
    };
  }

  async contarNaoLidos(usuarioId: number): Promise<number> {
    const db = this.exigirBanco();
    const res = await db
      .selectFrom("avisos")
      .select(sql<number>`count(*)::int`.as("total"))
      .where("usuario_id", "=", usuarioId)
      .where("lido_em", "is", null)
      .executeTakeFirst();
    return res?.total ?? 0;
  }

  async marcarLido(avisoId: number, usuarioId: number) {
    const db = this.exigirBanco();
    const agora = this.relogio.agora();
    const atualizado = await db
      .updateTable("avisos")
      .set({ lido_em: sql`coalesce(lido_em, ${agora})` })
      .where("id", "=", avisoId)
      .where("usuario_id", "=", usuarioId)
      .returningAll()
      .executeTakeFirst();

    if (!atualizado) {
      throw new DominioErro("NAO_ENCONTRADO", "Aviso não encontrado");
    }

    return {
      id: atualizado.id,
      lido_em: atualizado.lido_em ? atualizado.lido_em.toISOString() : null,
    };
  }

  async marcarTodosLidos(usuarioId: number) {
    const db = this.exigirBanco();
    const agora = this.relogio.agora();
    const res = await db
      .updateTable("avisos")
      .set({ lido_em: agora })
      .where("usuario_id", "=", usuarioId)
      .where("lido_em", "is", null)
      .returning("id")
      .execute();
    return { marcados: res.length };
  }

  async obterPreferencias(usuarioId: number) {
    const db = this.exigirBanco();
    const pref = await db
      .selectFrom("preferencias_avisos")
      .select(["usuario_id", "sino", "atualizado_em"])
      .where("usuario_id", "=", usuarioId)
      .executeTakeFirst();
    return {
      usuario_id: usuarioId,
      sino: pref ? pref.sino : true,
      atualizado_em: pref ? pref.atualizado_em.toISOString() : null,
    };
  }

  async atualizarPreferencias(usuarioId: number, dados: AtualizarPreferenciasAvisosInput) {
    const db = this.exigirBanco();
    const agora = this.relogio.agora();
    const salvo = await db
      .insertInto("preferencias_avisos")
      .values({ usuario_id: usuarioId, sino: dados.sino, atualizado_em: agora })
      .onConflict((oc) =>
        oc.column("usuario_id").doUpdateSet({ sino: dados.sino, atualizado_em: agora }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();
    return {
      usuario_id: salvo.usuario_id,
      sino: salvo.sino,
      atualizado_em: salvo.atualizado_em.toISOString(),
    };
  }

  async gerarAlertasVencimentoCron() {
    const db = this.exigirBanco();
    const agora = this.relogio.agora();
    const hojeIso = dataHojeSaoPaulo(agora);
    const limiteD5 = somarDias(hojeIso, 5);
    const limiteD30 = somarDias(hojeIso, 30);

    const execucao = await db
      .insertInto("jobs_execucoes")
      .values({ nome: "alertas-vencimento", iniciado_em: agora })
      .returning("id")
      .executeTakeFirstOrThrow();

    try {
      const usuariosAtivos = await db
        .selectFrom("usuarios as u")
        .leftJoin("preferencias_avisos as pa", "pa.usuario_id", "u.id")
        .select(["u.id", "u.perfil"])
        .where("u.ativo", "=", true)
        .where("u.deletado_em", "is", null)
        .where(sql<boolean>`coalesce(pa.sino, true)`, "=", true)
        .execute();

      const porPerfil = new Map<string, number[]>();
      const sinoAtivo = new Set<number>();
      for (const u of usuariosAtivos) {
        sinoAtivo.add(u.id);
        const lista = porPerfil.get(u.perfil) ?? [];
        lista.push(u.id);
        porPerfil.set(u.perfil, lista);
      }

      const idsPerfis = (...perfis: string[]): number[] => {
        const res = new Set<number>();
        for (const p of perfis) {
          for (const id of porPerfil.get(p) ?? []) {
            res.add(id);
          }
        }
        return [...res];
      };

      const [finAtivo, ctAtivo, opAtivo, negAtivo, cadAtivo, comAtivo] = await Promise.all([
        this.modulos.estaAtivo("financeiro"),
        this.modulos.estaAtivo("contratos"),
        this.modulos.estaAtivo("operacoes"),
        this.modulos.estaAtivo("negocios"),
        this.modulos.estaAtivo("cadastros"),
        this.modulos.estaAtivo("comercial"),
      ]);

      const [
        cobrancas,
        contratos,
        seguros,
        tributos,
        garantias,
        cicloAberto,
        pessoasPend,
        imoveisPend,
        leadsAtrib,
        followUps,
      ] = await Promise.all([
        finAtivo
          ? db
              .selectFrom("cobrancas as c")
              .select(["c.id", "c.competencia", "c.vencimento_efetivo", "c.status"])
              .where("c.status", "in", ["aberta", "atrasada"])
              .where("c.vencimento_efetivo", "<=", limiteD5)
              .execute()
          : Promise.resolve([]),
        ctAtivo
          ? db
              .selectFrom("contratos as c")
              .select(["c.id", "c.codigo", "c.fim"])
              .where("c.status", "in", ["ativo", "em_renovacao"])
              .where("c.deletado_em", "is", null)
              .where("c.fim", "<=", limiteD30)
              .execute()
          : Promise.resolve([]),
        opAtivo
          ? db
              .selectFrom("seguros as s")
              .select(["s.id", "s.codigo", "s.vigencia_fim"])
              .where("s.estado", "!=", "cancelado")
              .where("s.deletado_em", "is", null)
              .where("s.vigencia_fim", "<=", limiteD30)
              .execute()
          : Promise.resolve([]),
        opAtivo
          ? db
              .selectFrom("tributos_imovel as t")
              .select(["t.id", "t.tipo", "t.exercicio", "t.numero_cota", "t.vencimento"])
              .where("t.pago_em", "is", null)
              .where("t.vencimento", "<=", limiteD5)
              .execute()
          : Promise.resolve([]),
        ctAtivo
          ? db
              .selectFrom("garantias as g")
              .innerJoin("contratos as c", "c.id", "g.contrato_id")
              .select(["g.id", "c.codigo as contrato_codigo", "g.status", "c.fim"])
              .where("c.status", "in", ["ativo", "em_renovacao"])
              .where("c.deletado_em", "is", null)
              .where((eb) => eb.or([eb("g.status", "=", "pendente"), eb("c.fim", "<=", limiteD30)]))
              .execute()
          : Promise.resolve([]),
        negAtivo
          ? db
              .selectFrom("negocios_ciclos")
              .select(["id", "inicio", "duracao_dias"])
              .where("estado", "=", "aberto")
              .executeTakeFirst()
          : Promise.resolve(undefined),
        cadAtivo
          ? db
              .selectFrom("pessoas")
              .select(["id", "codigo", "nome"])
              .where("pendente", "=", true)
              .where("deletado_em", "is", null)
              .execute()
          : Promise.resolve([]),
        cadAtivo
          ? db
              .selectFrom("imoveis")
              .select(["id", "codigo"])
              .where("pendente", "=", true)
              .where("deletado_em", "is", null)
              .execute()
          : Promise.resolve([]),
        comAtivo
          ? db
              .selectFrom("leads as l")
              .innerJoin("pessoa_corretor as pc", "pc.pessoa_id", "l.corretor_id")
              .select(["l.id", "l.codigo", "l.nome", "pc.usuario_id"])
              .where("l.tipo_registro", "=", "lead")
              .where("l.deletado_em", "is", null)
              .where("pc.usuario_id", "is not", null)
              .execute()
          : Promise.resolve([]),
        comAtivo
          ? db
              .selectFrom("lead_followups as f")
              .innerJoin("leads as l", "l.id", "f.lead_id")
              .leftJoin("pessoa_corretor as pc", "pc.pessoa_id", "l.corretor_id")
              .select([
                "f.id",
                "f.lead_id",
                "l.nome as lead_nome",
                "f.data_agendada",
                "pc.usuario_id",
              ])
              .where("f.status", "=", "pendente")
              .where("l.deletado_em", "is", null)
              .where("f.data_agendada", "<=", hojeIso)
              .execute()
          : Promise.resolve([]),
      ]);

      const candidatos: AvisoCandidato[] = [];

      const pushPara = (
        destinatarios: number[],
        tipo: TipoAviso,
        mensagem: string,
        link: string,
        origemChave: string,
      ) => {
        for (const uid of destinatarios) {
          if (sinoAtivo.has(uid)) {
            candidatos.push({
              usuario_id: uid,
              tipo,
              mensagem,
              link,
              origem_chave: origemChave,
            });
          }
        }
      };

      const destFin = idsPerfis("gestor", "financeiro");
      const destAdm = idsPerfis("gestor", "administrativo");
      const destGestor = idsPerfis("gestor");

      for (const c of cobrancas) {
        pushPara(
          destFin,
          "vencimento",
          `Cobrança #${c.id} (${c.competencia}) com vencimento em ${c.vencimento_efetivo}`,
          "/financeiro",
          `venc_cobranca:${c.id}:${c.vencimento_efetivo}`,
        );
      }

      for (const c of contratos) {
        pushPara(
          destAdm,
          "vencimento",
          `Contrato ${c.codigo} vence em ${c.fim}`,
          `/contratos/${c.id}`,
          `venc_contrato:${c.id}:${c.fim}`,
        );
      }

      for (const s of seguros) {
        pushPara(
          destAdm,
          "vencimento",
          `Seguro ${s.codigo} vence em ${s.vigencia_fim}`,
          "/operacoes",
          `venc_seguro:${s.id}:${s.vigencia_fim}`,
        );
      }

      for (const t of tributos) {
        pushPara(
          destFin,
          "vencimento",
          `Tributo ${t.tipo.toUpperCase()} (${t.exercicio} cota ${t.numero_cota}) vence em ${t.vencimento}`,
          "/operacoes",
          `venc_tributo:${t.id}:${t.vencimento}`,
        );
      }

      for (const g of garantias) {
        pushPara(
          destAdm,
          "vencimento",
          `Garantia #${g.id} do contrato ${g.contrato_codigo} requer atenção (${g.status})`,
          "/contratos",
          `venc_garantia:${g.id}:${g.status}:${g.fim}`,
        );
      }

      if (cicloAberto) {
        pushPara(
          destAdm,
          "ciclo_bimestral",
          `Ciclo bimestral #${cicloAberto.id} aberto para atualização de proprietários`,
          "/negocios",
          `ciclo_bimestral:${cicloAberto.id}`,
        );
      }

      for (const p of pessoasPend) {
        pushPara(
          destAdm,
          "pendencia",
          `Cadastro pendente de revisão: ${p.codigo} (${p.nome})`,
          "/cadastros/pendentes",
          `pendencia_pessoa:${p.id}`,
        );
      }

      for (const im of imoveisPend) {
        pushPara(
          destAdm,
          "pendencia",
          `Imóvel pendente de revisão: ${im.codigo}`,
          "/cadastros/pendentes",
          `pendencia_imovel:${im.id}`,
        );
      }

      for (const l of leadsAtrib) {
        if (l.usuario_id) {
          pushPara(
            [l.usuario_id],
            "atribuicao",
            `Lead atribuído: ${l.codigo} (${l.nome})`,
            `/comercial/leads/${l.id}`,
            `lead_atribuicao:${l.id}:${l.usuario_id}`,
          );
        }
      }

      for (const f of followUps) {
        const dest = f.usuario_id ? [f.usuario_id] : destGestor;
        pushPara(
          dest,
          "lembrete",
          `Follow-up pendente para ${f.lead_nome} (${f.data_agendada})`,
          `/comercial/leads/${f.lead_id}`,
          `lembrete_fup:${f.id}:${f.data_agendada}`,
        );
      }

      let inseridos = 0;
      const TAMANHO_LOTE = 500;
      for (let i = 0; i < candidatos.length; i += TAMANHO_LOTE) {
        const lote = candidatos.slice(i, i + TAMANHO_LOTE);
        const res = await db
          .insertInto("avisos")
          .values(
            lote.map((c) => ({
              usuario_id: c.usuario_id,
              tipo: c.tipo,
              mensagem: c.mensagem,
              link: c.link,
              criado_em: agora,
              origem_chave: c.origem_chave,
            })),
          )
          .onConflict((oc) => oc.columns(["usuario_id", "origem_chave"]).doNothing())
          .returning("id")
          .execute();
        inseridos += res.length;
      }

      const resultado = { candidatos: candidatos.length, inseridos };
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
}
