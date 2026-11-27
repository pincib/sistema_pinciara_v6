import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { BuscaService } from "../nucleo/busca/busca.service.js";
import { LixeiraService } from "../nucleo/lixeira/lixeira.registry.js";
import { escaparLike } from "../shared-kernel/banco.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";
import {
  contarDeletadosTabela,
  purgarRegistroDefinitivo,
  restaurarRegistroDeletado,
} from "../shared-kernel/soft-delete.js";
import { PlacasRepository } from "./placas.repository.js";

@Injectable()
export class PlacaLixeiraBuscaProvider implements OnModuleInit {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(LixeiraService) private readonly lixeira: LixeiraService,
    @Inject(BuscaService) private readonly busca: BuscaService,
    @Inject(PlacasRepository) private readonly placasRepo: PlacasRepository,
  ) {}

  onModuleInit(): void {
    this.lixeira.registrarProvedor({
      entidade: "placa",
      modulo: "placas",
      listarDeletados: async (ctx) => {
        if (!this.db) return [];
        let q = this.db
          .selectFrom("placas")
          .select(["id", "codigo", "material", "estado", "deletado_em", "criado_por"])
          .where("deletado_em", "is not", null);
        if (!ctx.podeGerenciarModulo) {
          q = q.where("criado_por", "=", ctx.usuarioId);
        }
        const rows = await q.orderBy("deletado_em", "desc").execute();
        return rows.map((r) => ({
          entidade: "placa",
          id: String(r.id),
          codigo: r.codigo,
          titulo: `${r.codigo} (${r.material})`,
          modulo: "placas",
          deletado_em: r.deletado_em ? r.deletado_em.toISOString() : null,
        }));
      },
      contarDeletados: async () => (this.db ? contarDeletadosTabela(this.db, "placas") : 0),
      restaurar: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) return null;
        if (!(await restaurarRegistroDeletado(tx, "placas", numId))) return null;
        const row = await tx
          .selectFrom("placas")
          .select(["id", "codigo", "material"])
          .where("id", "=", numId)
          .executeTakeFirst();
        return row
          ? {
              entidade: "placa",
              id: String(row.id),
              codigo: row.codigo,
              titulo: `${row.codigo} (${row.material})`,
              modulo: "placas",
              deletado_em: null,
            }
          : null;
      },
      apagarDefinitivo: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) return { encontrado: false };
        const placa = await this.placasRepo.buscarPorId(numId, tx, true);
        if (!placa?.deletado_em) return { encontrado: false };
        if (placa.estado === "utilizada") {
          return {
            encontrado: true,
            dependencias: [`Placa utilizada no imóvel #${String(placa.imovel_id)}`],
          };
        }
        await purgarRegistroDefinitivo(tx, "placas", numId);
        return { encontrado: true };
      },
    });

    this.busca.registrarProvedor({
      entidade: "placa",
      modulo: "placas",
      acao: "ler",
      buscar: async (termo, limite) => {
        if (!this.db) return [];
        const padrao = `%${escaparLike(termo.toLowerCase())}%`;
        const rows = await this.db
          .selectFrom("placas")
          .select(["id", "codigo", "material", "estado", "altura_cm", "comprimento_cm"])
          .where("deletado_em", "is", null)
          .where((eb) =>
            eb.or([
              eb(sql<boolean>`lower(codigo) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(material) LIKE ${padrao} ESCAPE '\\'`, "=", true),
            ]),
          )
          .orderBy("id", "desc")
          .limit(limite)
          .execute();
        return rows.map((r) => ({
          entidade: "placa",
          id: String(r.id),
          codigo: r.codigo,
          titulo: `${r.codigo} — ${r.altura_cm}x${r.comprimento_cm}cm (${r.material})`,
          subtitulo: `Estado: ${r.estado}`,
          documentoMascarado: null,
          rota: `/cadastros/placas?placaId=${r.id}`,
        }));
      },
      buscarPorCodigo: async (codigoUpper) => {
        if (!this.db) return [];
        const row = await this.db
          .selectFrom("placas")
          .select(["id", "codigo", "material", "estado", "altura_cm", "comprimento_cm"])
          .where("deletado_em", "is", null)
          .where(sql`upper(codigo)`, "=", codigoUpper)
          .executeTakeFirst();
        return row
          ? [
              {
                entidade: "placa",
                id: String(row.id),
                codigo: row.codigo,
                titulo: `${row.codigo} — ${row.altura_cm}x${row.comprimento_cm}cm (${row.material})`,
                subtitulo: `Estado: ${row.estado}`,
                documentoMascarado: null,
                rota: `/cadastros/placas?placaId=${row.id}`,
              },
            ]
          : [];
      },
    });
  }
}
