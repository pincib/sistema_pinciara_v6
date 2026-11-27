import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { BuscaService } from "../nucleo/busca/busca.service.js";
import { ExportacoesService } from "../nucleo/exportacoes/exportacoes.service.js";
import { LixeiraService } from "../nucleo/lixeira/lixeira.registry.js";
import { escaparLike } from "../shared-kernel/banco.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";
import {
  contarDeletadosTabela,
  purgarRegistroDefinitivo,
  restaurarRegistroDeletado,
} from "../shared-kernel/soft-delete.js";
import { ManutencoesRepository } from "./manutencoes/manutencoes.repository.js";

const LIMITE_EXPORTACAO = 5000;

@Injectable()
export class OperacoesProviders implements OnModuleInit {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(LixeiraService) private readonly lixeira: LixeiraService,
    @Inject(BuscaService) private readonly busca: BuscaService,
    @Inject(ExportacoesService) private readonly exportacoes: ExportacoesService,
    @Inject(ManutencoesRepository) private readonly manutencoesRepo: ManutencoesRepository,
  ) {}

  onModuleInit(): void {
    this.lixeira.registrarProvedor({
      entidade: "manutencao",
      modulo: "operacoes",
      listarDeletados: async (ctx) => {
        if (!this.db) {
          return [];
        }
        let q = this.db
          .selectFrom("manutencoes")
          .select(["id", "codigo", "descricao", "deletado_em", "criado_por"])
          .where("deletado_em", "is not", null);
        if (!ctx.podeGerenciarModulo) {
          q = q.where("criado_por", "=", ctx.usuarioId);
        }
        const rows = await q.orderBy("deletado_em", "desc").execute();
        return rows.map((r) => ({
          entidade: "manutencao",
          id: String(r.id),
          codigo: r.codigo,
          titulo: r.descricao,
          modulo: "operacoes",
          deletado_em: r.deletado_em ? r.deletado_em.toISOString() : null,
        }));
      },
      contarDeletados: async () => {
        if (!this.db) {
          return 0;
        }
        return contarDeletadosTabela(this.db, "manutencoes");
      },
      restaurar: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) {
          return null;
        }
        const ok = await restaurarRegistroDeletado(tx, "manutencoes", numId);
        if (!ok) {
          return null;
        }
        const row = await tx
          .selectFrom("manutencoes")
          .select(["id", "codigo", "descricao"])
          .where("id", "=", numId)
          .executeTakeFirst();
        return row
          ? {
              entidade: "manutencao",
              id: String(row.id),
              codigo: row.codigo,
              titulo: row.descricao,
              modulo: "operacoes",
              deletado_em: null,
            }
          : null;
      },
      apagarDefinitivo: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) {
          return { encontrado: false };
        }
        const atual = await this.manutencoesRepo.buscarPorId(numId, tx, true);
        if (!atual?.deletado_em) {
          return { encontrado: false };
        }
        if (atual.despesa_id !== null) {
          return { encontrado: true, dependencias: ["Despesa vinculada"] };
        }
        await purgarRegistroDefinitivo(tx, "manutencoes", numId);
        return { encontrado: true };
      },
    });

    this.busca.registrarProvedor({
      entidade: "manutencao",
      modulo: "operacoes",
      acao: "ler",
      buscar: async (termo, limite) => {
        if (!this.db) {
          return [];
        }
        const padrao = `%${escaparLike(termo.toLowerCase())}%`;
        const rows = await this.db
          .selectFrom("manutencoes")
          .select(["id", "codigo", "descricao", "categoria", "estado"])
          .where("deletado_em", "is", null)
          .where((eb) =>
            eb.or([
              eb(sql<boolean>`lower(codigo) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(descricao) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(categoria) LIKE ${padrao} ESCAPE '\\'`, "=", true),
            ]),
          )
          .orderBy("id", "desc")
          .limit(limite)
          .execute();
        return rows.map((r) => ({
          entidade: "manutencao",
          id: String(r.id),
          codigo: r.codigo,
          titulo: r.descricao,
          subtitulo: `${r.codigo} • ${r.categoria} • ${r.estado}`,
          documentoMascarado: null,
          rota: `/operacoes?aba=manutencoes&id=${r.id}`,
        }));
      },
      buscarPorCodigo: async (codigoUpper) => {
        if (!this.db) {
          return [];
        }
        const row = await this.db
          .selectFrom("manutencoes")
          .select(["id", "codigo", "descricao", "categoria", "estado"])
          .where("deletado_em", "is", null)
          .where(sql`upper(codigo)`, "=", codigoUpper)
          .executeTakeFirst();
        return row
          ? [
              {
                entidade: "manutencao",
                id: String(row.id),
                codigo: row.codigo,
                titulo: row.descricao,
                subtitulo: `${row.codigo} • ${row.categoria} • ${row.estado}`,
                documentoMascarado: null,
                rota: `/operacoes?aba=manutencoes&id=${row.id}`,
              },
            ]
          : [];
      },
    });

    this.exportacoes.registrarProvedor({
      listagem: "manutencoes",
      modulo: "operacoes",
      acao: "ler",
      titulo: "Manutenções",
      colunas: [
        { chave: "codigo", titulo: "Código" },
        { chave: "categoria", titulo: "Categoria" },
        { chave: "descricao", titulo: "Descrição" },
        { chave: "prioridade", titulo: "Prioridade" },
        { chave: "responsavel_custo", titulo: "Responsável" },
        { chave: "estado", titulo: "Estado" },
        { chave: "recorrente", titulo: "Recorrente", tipo: "booleano" },
      ],
      consultarLinhas: async (filtros) => {
        if (!this.db) {
          return [];
        }
        let q = this.db
          .selectFrom("manutencoes")
          .select([
            "codigo",
            "categoria",
            "descricao",
            "prioridade",
            "responsavel_custo",
            "estado",
            "recorrente",
          ])
          .where("deletado_em", "is", null);

        if (filtros.q) {
          const padrao = `%${escaparLike(filtros.q.toLowerCase())}%`;
          q = q.where((eb) =>
            eb.or([
              eb(sql<boolean>`lower(codigo) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(descricao) LIKE ${padrao} ESCAPE '\\'`, "=", true),
            ]),
          );
        }

        const rows = await q.orderBy("id", "desc").limit(LIMITE_EXPORTACAO).execute();
        return rows.map((r) => ({
          codigo: r.codigo,
          categoria: r.categoria,
          descricao: r.descricao,
          prioridade: r.prioridade,
          responsavel_custo: r.responsavel_custo,
          estado: r.estado,
          recorrente: r.recorrente,
        }));
      },
    });
  }
}
