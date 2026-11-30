import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import type { Kysely } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { LixeiraService } from "../nucleo/lixeira/lixeira.registry.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";
import { contarDeletadosTabela } from "../shared-kernel/soft-delete.js";
import { NotasService } from "./notas/notas.service.js";

@Injectable()
export class ProdutividadeProviders implements OnModuleInit {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(LixeiraService) private readonly lixeira: LixeiraService,
    @Inject(NotasService) private readonly notasService: NotasService,
  ) {}

  onModuleInit(): void {
    this.lixeira.registrarProvedor({
      entidade: "nota",
      modulo: "produtividade",
      listarDeletados: async (ctx) => {
        if (!this.db) {
          return [];
        }
        let q = this.db
          .selectFrom("notas")
          .select(["id", "titulo", "deletado_em", "criado_por"])
          .where("deletado_em", "is not", null);
        if (!ctx.podeGerenciarModulo) {
          q = q.where("criado_por", "=", ctx.usuarioId);
        }
        const rows = await q.orderBy("deletado_em", "desc").execute();
        return rows.map((r) => ({
          entidade: "nota",
          id: String(r.id),
          codigo: null,
          titulo: r.titulo,
          modulo: "produtividade",
          deletado_em: r.deletado_em ? r.deletado_em.toISOString() : null,
        }));
      },
      contarDeletados: async () => {
        if (!this.db) {
          return 0;
        }
        return contarDeletadosTabela(this.db, "notas");
      },
      restaurar: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) {
          return null;
        }
        const restaurada = await this.notasService.restaurarDaLixeiraNaTransacao(tx, numId);
        if (!restaurada) {
          return null;
        }
        return {
          entidade: "nota",
          id: String(restaurada.id),
          codigo: null,
          titulo: restaurada.titulo,
          modulo: "produtividade",
          deletado_em: null,
        };
      },
      apagarDefinitivo: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) {
          return { encontrado: false };
        }
        const atual = await tx
          .selectFrom("notas")
          .select(["id", "deletado_em"])
          .where("id", "=", numId)
          .executeTakeFirst();
        if (!atual?.deletado_em) {
          return { encontrado: false };
        }
        const filhas = await tx
          .selectFrom("notas")
          .select("id")
          .where("parent_id", "=", numId)
          .limit(1)
          .executeTakeFirst();
        if (filhas) {
          return { encontrado: true, dependencias: ["Notas filhas vinculadas"] };
        }
        await tx.deleteFrom("notas").where("id", "=", numId).execute();
        return { encontrado: true };
      },
    });

    this.lixeira.registrarProvedor({
      entidade: "kanban_quadro",
      modulo: "produtividade",
      listarDeletados: async (ctx) => {
        if (!this.db) {
          return [];
        }
        let q = this.db
          .selectFrom("kanban_quadros")
          .select(["id", "nome", "deletado_em", "criado_por"])
          .where("deletado_em", "is not", null);
        if (!ctx.podeGerenciarModulo) {
          q = q.where("criado_por", "=", ctx.usuarioId);
        }
        const rows = await q.orderBy("deletado_em", "desc").execute();
        return rows.map((r) => ({
          entidade: "kanban_quadro",
          id: String(r.id),
          codigo: null,
          titulo: r.nome,
          modulo: "produtividade",
          deletado_em: r.deletado_em ? r.deletado_em.toISOString() : null,
        }));
      },
      contarDeletados: async () => {
        if (!this.db) {
          return 0;
        }
        return contarDeletadosTabela(this.db, "kanban_quadros");
      },
      restaurar: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) {
          return null;
        }
        const restaurado = await tx
          .updateTable("kanban_quadros")
          .set({ deletado_em: null, atualizado_em: new Date() })
          .where("id", "=", numId)
          .where("deletado_em", "is not", null)
          .returning(["id", "nome"])
          .executeTakeFirst();
        if (!restaurado) {
          return null;
        }
        return {
          entidade: "kanban_quadro",
          id: String(restaurado.id),
          codigo: null,
          titulo: restaurado.nome,
          modulo: "produtividade",
          deletado_em: null,
        };
      },
      apagarDefinitivo: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) {
          return { encontrado: false };
        }
        const apagado = await tx
          .deleteFrom("kanban_quadros")
          .where("id", "=", numId)
          .where("deletado_em", "is not", null)
          .returning("id")
          .executeTakeFirst();
        return { encontrado: Boolean(apagado) };
      },
    });
  }
}
