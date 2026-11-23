import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { escaparLike } from "../../shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";
import {
  purgarRegistroDefinitivo,
  restaurarRegistroDeletado,
} from "../../shared-kernel/soft-delete.js";
import { BuscaService } from "../busca/busca.service.js";
import { LixeiraService } from "../lixeira/lixeira.registry.js";

@Injectable()
export class UsuarioLixeiraBuscaProvider implements OnModuleInit {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(LixeiraService) private readonly lixeira: LixeiraService,
    @Inject(BuscaService) private readonly busca: BuscaService,
  ) {}

  onModuleInit(): void {
    this.lixeira.registrarProvedor({
      entidade: "usuario",
      modulo: "nucleo",
      somenteGestor: true,
      listarDeletados: async () => {
        if (!this.db) {
          return [];
        }
        const rows = await this.db
          .selectFrom("usuarios")
          .select(["id", "nome", "deletado_em"])
          .where("deletado_em", "is not", null)
          .orderBy("deletado_em", "desc")
          .execute();
        return rows.map((r) => ({
          entidade: "usuario",
          id: String(r.id),
          codigo: null,
          titulo: r.nome,
          modulo: "nucleo",
          deletado_em: r.deletado_em ? r.deletado_em.toISOString() : null,
        }));
      },
      contarDeletados: async () => {
        if (!this.db) {
          return 0;
        }
        const res = await this.db
          .selectFrom("usuarios")
          .select(sql<number>`count(*)::int`.as("total"))
          .where("deletado_em", "is not", null)
          .executeTakeFirst();
        return res?.total ?? 0;
      },
      restaurar: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) {
          return null;
        }
        const ok = await restaurarRegistroDeletado(tx, "usuarios", numId);
        if (!ok) {
          return null;
        }
        const row = await tx
          .selectFrom("usuarios")
          .select(["id", "nome"])
          .where("id", "=", numId)
          .executeTakeFirst();
        return row
          ? {
              entidade: "usuario",
              id: String(row.id),
              codigo: null,
              titulo: row.nome,
              modulo: "nucleo",
              deletado_em: null,
            }
          : null;
      },
      apagarDefinitivo: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) {
          return { encontrado: false };
        }
        const alvo = await tx
          .selectFrom("usuarios")
          .select(["id", "perfil"])
          .where("id", "=", numId)
          .where("deletado_em", "is not", null)
          .executeTakeFirst();
        if (!alvo) {
          return { encontrado: false };
        }
        const sessoesAtivas = await tx
          .selectFrom("sessoes")
          .select(sql<number>`count(*)::int`.as("total"))
          .where("usuario_id", "=", numId)
          .executeTakeFirst();
        if ((sessoesAtivas?.total ?? 0) > 0) {
          return { encontrado: true, dependencias: ["Sessões históricas vinculadas"] };
        }
        await purgarRegistroDefinitivo(tx, "usuarios", numId);
        return { encontrado: true };
      },
    });

    this.busca.registrarProvedor({
      entidade: "usuario",
      modulo: "nucleo",
      acao: "ler",
      somenteGestor: true,
      buscar: async (termo, limite) => {
        if (!this.db) {
          return [];
        }
        const padrao = `%${escaparLike(termo.toLowerCase())}%`;
        const rows = await this.db
          .selectFrom("usuarios")
          .select(["id", "nome", "email", "perfil"])
          .where("deletado_em", "is", null)
          .where((eb) =>
            eb.or([
              eb(sql<boolean>`lower(nome) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(email) LIKE ${padrao} ESCAPE '\\'`, "=", true),
            ]),
          )
          .orderBy("id", "asc")
          .limit(limite)
          .execute();
        return rows.map((r) => ({
          entidade: "usuario",
          id: String(r.id),
          codigo: null,
          titulo: r.nome,
          subtitulo: `${r.perfil} • ${r.email}`,
          documentoMascarado: null,
          rota: `/admin/usuarios`,
        }));
      },
    });
  }
}
