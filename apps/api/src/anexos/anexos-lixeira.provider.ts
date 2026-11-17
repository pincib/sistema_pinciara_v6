import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import type { Kysely } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { LixeiraService } from "../nucleo/lixeira/lixeira.registry.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";
import {
  contarDeletadosTabela,
  purgarRegistroDefinitivo,
  restaurarRegistroDeletado,
} from "../shared-kernel/soft-delete.js";
import { AnexosRepository } from "./anexos.repository.js";
import { ARMAZENAMENTO_ANEXOS_TOKEN, type ArmazenamentoAnexos } from "./armazenamento.port.js";

@Injectable()
export class AnexosLixeiraProvider implements OnModuleInit {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(LixeiraService) private readonly lixeira: LixeiraService,
    @Inject(AnexosRepository) private readonly repo: AnexosRepository,
    @Inject(ARMAZENAMENTO_ANEXOS_TOKEN) private readonly storage: ArmazenamentoAnexos,
  ) {}

  onModuleInit(): void {
    this.lixeira.registrarProvedor({
      entidade: "anexo",
      modulo: "anexos",
      listarDeletados: async (ctx) => {
        if (!this.db) return [];
        let q = this.db
          .selectFrom("anexos")
          .select(["id", "nome_original", "categoria", "deletado_em", "criado_por"])
          .where("deletado_em", "is not", null);
        if (!ctx.podeGerenciarModulo) {
          q = q.where("criado_por", "=", ctx.usuarioId);
        }
        const rows = await q.orderBy("deletado_em", "desc").execute();
        return rows.map((r) => ({
          entidade: "anexo",
          id: String(r.id),
          codigo: null,
          titulo: `${r.nome_original} (${r.categoria})`,
          modulo: "anexos",
          deletado_em: r.deletado_em ? r.deletado_em.toISOString() : null,
        }));
      },
      contarDeletados: async () => (this.db ? contarDeletadosTabela(this.db, "anexos") : 0),
      restaurar: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) return null;
        if (!(await restaurarRegistroDeletado(tx, "anexos", numId))) return null;
        const row = await tx
          .selectFrom("anexos")
          .select(["id", "nome_original", "categoria"])
          .where("id", "=", numId)
          .executeTakeFirst();
        return row
          ? {
              entidade: "anexo",
              id: String(row.id),
              codigo: null,
              titulo: `${row.nome_original} (${row.categoria})`,
              modulo: "anexos",
              deletado_em: null,
            }
          : null;
      },
      apagarDefinitivo: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) return { encontrado: false };
        const anexo = await this.repo.buscarPorId(numId, tx, true);
        if (!anexo?.deletado_em) return { encontrado: false };
        await purgarRegistroDefinitivo(tx, "anexos", numId);
        await this.storage.apagarArquivo(anexo.drive_file_id).catch(() => {});
        return { encontrado: true };
      },
    });
  }
}
