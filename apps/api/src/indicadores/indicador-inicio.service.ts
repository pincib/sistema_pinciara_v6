import { Inject, Injectable } from "@nestjs/common";
import { DominioErro, type PerfilUsuario } from "@pinciara/shared";
import type { Kysely } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { ModulosRegistryService } from "../nucleo/modulos.registry.js";
import { PermissoesService } from "../nucleo/perfis/permissoes.service.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";
import { IndicadorAdministrativoService } from "./indicador-administrativo.service.js";
import { IndicadorComercialService } from "./indicador-comercial.service.js";
import { IndicadorFinanceiroService } from "./indicador-financeiro.service.js";
import type { PeriodoResolvido } from "./periodo.helper.js";

@Injectable()
export class IndicadorInicioService {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(PermissoesService) private readonly permissoes: PermissoesService,
    @Inject(ModulosRegistryService) private readonly modulos: ModulosRegistryService,
    @Inject(IndicadorFinanceiroService) private readonly financeiro: IndicadorFinanceiroService,
    @Inject(IndicadorComercialService) private readonly comercial: IndicadorComercialService,
    @Inject(IndicadorAdministrativoService)
    private readonly administrativo: IndicadorAdministrativoService,
  ) {}

  private exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new DominioErro("ERRO_INTERNO", "Banco de dados indisponível");
    }
    return this.db;
  }

  async calcular(periodo: PeriodoResolvido, usuario: { id: number; perfil: PerfilUsuario }) {
    const db = this.exigirBanco();

    if (usuario.perfil === "gestor") {
      const finAtivo = await this.modulos.estaAtivo("financeiro");
      const [fin, com, adm, atividade] = await Promise.all([
        finAtivo ? this.financeiro.calcular(periodo, false) : Promise.resolve(null),
        this.comercial.calcular(periodo, { comparar: false }),
        this.administrativo.calcular(periodo),
        db
          .selectFrom("auditoria")
          .select(["id", "acao", "entidade", "entidade_id", "criado_em"])
          .orderBy("id", "desc")
          .limit(10)
          .execute(),
      ]);

      return {
        perfil: "gestor" as const,
        series: fin ? fin.series : com.series,
        categorias: fin ? fin.categorias : com.categorias,
        total: {
          ...(fin ? { financeiro: fin.total } : {}),
          comercial: com.total,
          administrativo: adm.total,
        },
        atividade_recente: atividade.map((a) => ({
          id: String(a.id),
          acao: a.acao,
          entidade: a.entidade,
          entidade_id: a.entidade_id,
          criado_em: a.criado_em.toISOString(),
        })),
        periodo: { tipo: periodo.tipo, inicio: periodo.inicio, fim: periodo.fim },
      };
    }

    if (usuario.perfil === "financeiro") {
      if (!(await this.modulos.estaAtivo("financeiro"))) {
        throw new DominioErro("NAO_ENCONTRADO", "Módulo desativado");
      }
      const fin = await this.financeiro.calcular(periodo, false);
      return { perfil: "financeiro" as const, ...fin };
    }

    if (usuario.perfil === "administrativo") {
      const adm = await this.administrativo.calcular(periodo);
      return { perfil: "administrativo" as const, ...adm };
    }

    // Perfil comercial: vê só os próprios leads e follow-ups (ou todos se a matriz permitir comercial.gerenciar)
    const podeVerTodos = await this.permissoes.temPermissao(
      usuario.perfil,
      "comercial",
      "gerenciar",
    );
    let corretorId: number | undefined;
    if (!podeVerTodos) {
      const corretor = await db
        .selectFrom("pessoa_corretor")
        .select("pessoa_id")
        .where("usuario_id", "=", usuario.id)
        .executeTakeFirst();
      corretorId = corretor?.pessoa_id ?? -1;
    }

    const hojeIni = new Date(`${periodo.referencia}T00:00:00.000-03:00`);
    const hojeFim = new Date(`${periodo.referencia}T23:59:59.999-03:00`);

    let qFollowUps = db
      .selectFrom("lead_followups as f")
      .innerJoin("leads as l", "l.id", "f.lead_id")
      .select(["f.id", "f.lead_id", "l.nome as lead_nome", "f.data_agendada", "f.tipo"])
      .where("l.tipo_registro", "=", "lead")
      .where("l.deletado_em", "is", null)
      .where("f.status", "=", "pendente")
      .orderBy("f.data_agendada", "asc")
      .limit(20);

    if (corretorId !== undefined) {
      qFollowUps = qFollowUps.where("l.corretor_id", "=", corretorId);
    }

    const [com, meusFollowUps, agendaHoje] = await Promise.all([
      this.comercial.calcular(periodo, { comparar: false, corretorId }),
      qFollowUps.execute(),
      db
        .selectFrom("agenda_eventos")
        .select(["id", "titulo", "inicio", "fim"])
        .where("usuario_id", "=", usuario.id)
        .where("fim", ">=", hojeIni)
        .where("inicio", "<=", hojeFim)
        .orderBy("inicio", "asc")
        .execute(),
    ]);

    return {
      perfil: "comercial" as const,
      series: com.series,
      categorias: com.categorias,
      total: com.total,
      meus_followups: meusFollowUps,
      agenda_hoje: agendaHoje.map((e) => ({
        id: e.id,
        titulo: e.titulo,
        inicio: e.inicio.toISOString(),
        fim: e.fim.toISOString(),
      })),
      periodo: com.periodo,
    };
  }
}
