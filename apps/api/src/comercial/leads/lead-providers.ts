import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { BuscaService } from "../../nucleo/busca/busca.service.js";
import { ExportacoesService } from "../../nucleo/exportacoes/exportacoes.service.js";
import { LixeiraService } from "../../nucleo/lixeira/lixeira.registry.js";
import { escaparLike } from "../../shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";
import {
  contarDeletadosTabela,
  purgarRegistroDefinitivo,
  restaurarRegistroDeletado,
} from "../../shared-kernel/soft-delete.js";
import { LeadsRepository } from "./leads.repository.js";

const LIMITE_EXPORTACAO = 5000;

@Injectable()
export class LeadProviders implements OnModuleInit {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(LixeiraService) private readonly lixeira: LixeiraService,
    @Inject(BuscaService) private readonly busca: BuscaService,
    @Inject(ExportacoesService) private readonly exportacoes: ExportacoesService,
    @Inject(LeadsRepository) private readonly leadsRepo: LeadsRepository,
  ) {}

  onModuleInit(): void {
    this.lixeira.registrarProvedor({
      entidade: "lead",
      modulo: "comercial",
      listarDeletados: async (ctx) => {
        if (!this.db) {
          return [];
        }
        let q = this.db
          .selectFrom("leads")
          .select(["id", "codigo", "nome", "deletado_em", "criado_por"])
          .where("deletado_em", "is not", null);
        if (!ctx.podeGerenciarModulo) {
          q = q.where("criado_por", "=", ctx.usuarioId);
        }
        const rows = await q.orderBy("deletado_em", "desc").execute();
        return rows.map((r) => ({
          entidade: "lead",
          id: String(r.id),
          codigo: r.codigo,
          titulo: r.nome,
          modulo: "comercial",
          deletado_em: r.deletado_em ? r.deletado_em.toISOString() : null,
        }));
      },
      contarDeletados: async () => {
        if (!this.db) {
          return 0;
        }
        return contarDeletadosTabela(this.db, "leads");
      },
      restaurar: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) {
          return null;
        }
        const ok = await restaurarRegistroDeletado(tx, "leads", numId);
        if (!ok) {
          return null;
        }
        const row = await tx
          .selectFrom("leads")
          .select(["id", "codigo", "nome"])
          .where("id", "=", numId)
          .executeTakeFirst();
        return row
          ? {
              entidade: "lead",
              id: String(row.id),
              codigo: row.codigo,
              titulo: row.nome,
              modulo: "comercial",
              deletado_em: null,
            }
          : null;
      },
      apagarDefinitivo: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) {
          return { encontrado: false };
        }
        const atual = await this.leadsRepo.buscarPorId(numId, tx, true);
        if (!atual?.deletado_em) {
          return { encontrado: false };
        }
        const dependencias: string[] = [];
        const hist = await tx
          .selectFrom("lead_historico_etapas")
          .select("id")
          .where("lead_id", "=", numId)
          .limit(1)
          .executeTakeFirst();
        if (hist) {
          dependencias.push("Histórico de etapas no funil");
        }
        const inter = await tx
          .selectFrom("lead_interacoes")
          .select("id")
          .where("lead_id", "=", numId)
          .limit(1)
          .executeTakeFirst();
        if (inter) {
          dependencias.push("Histórico de interações do lead");
        }
        const reat = await tx
          .selectFrom("lead_reatribuicoes")
          .select("id")
          .where("lead_id", "=", numId)
          .limit(1)
          .executeTakeFirst();
        if (reat) {
          dependencias.push("Histórico de reatribuições do lead");
        }
        if (dependencias.length > 0) {
          return { encontrado: true, dependencias };
        }
        await purgarRegistroDefinitivo(tx, "leads", numId);
        return { encontrado: true };
      },
    });

    this.busca.registrarProvedor({
      entidade: "lead",
      modulo: "comercial",
      acao: "ler",
      buscar: async (termo, limite) => {
        if (!this.db) {
          return [];
        }
        const padrao = `%${escaparLike(termo.toLowerCase())}%`;
        const rows = await this.db
          .selectFrom("leads")
          .select(["id", "codigo", "nome", "tipo_registro", "etapa"])
          .where("deletado_em", "is", null)
          .where((eb) =>
            eb.or([
              eb(sql<boolean>`lower(codigo) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(nome) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`coalesce(telefone, '') LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(coalesce(email, '')) LIKE ${padrao} ESCAPE '\\'`, "=", true),
            ]),
          )
          .orderBy("id", "desc")
          .limit(limite)
          .execute();
        return rows.map((r) => ({
          entidade: "lead",
          id: String(r.id),
          codigo: r.codigo,
          titulo: r.nome,
          subtitulo: `${r.codigo} • ${r.tipo_registro} • ${r.etapa}`,
          documentoMascarado: null,
          rota: `/comercial/leads/${r.id}`,
        }));
      },
      buscarPorCodigo: async (codigoUpper) => {
        if (!this.db) {
          return [];
        }
        const row = await this.db
          .selectFrom("leads")
          .select(["id", "codigo", "nome", "tipo_registro", "etapa"])
          .where("deletado_em", "is", null)
          .where(sql`upper(codigo)`, "=", codigoUpper)
          .executeTakeFirst();
        return row
          ? [
              {
                entidade: "lead",
                id: String(row.id),
                codigo: row.codigo,
                titulo: row.nome,
                subtitulo: `${row.codigo} • ${row.tipo_registro} • ${row.etapa}`,
                documentoMascarado: null,
                rota: `/comercial/leads/${row.id}`,
              },
            ]
          : [];
      },
    });

    this.exportacoes.registrarProvedor({
      listagem: "leads",
      modulo: "comercial",
      acao: "ler",
      titulo: "Leads e Contatos",
      colunas: [
        { chave: "codigo", titulo: "Código" },
        { chave: "tipo_registro", titulo: "Tipo" },
        { chave: "nome", titulo: "Nome" },
        { chave: "telefone", titulo: "Telefone" },
        { chave: "email", titulo: "E-mail" },
        { chave: "etapa", titulo: "Etapa" },
        { chave: "status_sla", titulo: "SLA" },
      ],
      consultarLinhas: async (filtros) => {
        if (!this.db) {
          return [];
        }
        let q = this.db
          .selectFrom("leads")
          .select(["codigo", "tipo_registro", "nome", "telefone", "email", "etapa", "status_sla"])
          .where("deletado_em", "is", null);

        if (filtros.q) {
          const padrao = `%${escaparLike(filtros.q.toLowerCase())}%`;
          q = q.where((eb) =>
            eb.or([
              eb(sql<boolean>`lower(codigo) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(nome) LIKE ${padrao} ESCAPE '\\'`, "=", true),
            ]),
          );
        }

        const rows = await q.orderBy("id", "desc").limit(LIMITE_EXPORTACAO).execute();
        return rows.map((r) => ({
          codigo: r.codigo,
          tipo_registro: r.tipo_registro,
          nome: r.nome,
          telefone: r.telefone ?? "",
          email: r.email ?? "",
          etapa: r.etapa,
          status_sla: r.status_sla,
        }));
      },
    });
  }
}
