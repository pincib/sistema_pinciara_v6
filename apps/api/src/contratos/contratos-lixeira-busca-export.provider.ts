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
import { ContratosRepository } from "./contratos.repository.js";

@Injectable()
export class ContratosLixeiraBuscaExportProvider implements OnModuleInit {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(LixeiraService) private readonly lixeira: LixeiraService,
    @Inject(BuscaService) private readonly busca: BuscaService,
    @Inject(ExportacoesService) private readonly exportacoes: ExportacoesService,
    @Inject(ContratosRepository) private readonly contratosRepo: ContratosRepository,
  ) {}

  onModuleInit(): void {
    this.lixeira.registrarProvedor({
      entidade: "contrato",
      modulo: "contratos",
      listarDeletados: async (ctx) => {
        if (!this.db) return [];
        let q = this.db
          .selectFrom("contratos")
          .select(["id", "codigo", "status", "deletado_em", "criado_por"])
          .where("deletado_em", "is not", null);
        if (!ctx.podeGerenciarModulo) {
          q = q.where("criado_por", "=", ctx.usuarioId);
        }
        const rows = await q.orderBy("deletado_em", "desc").execute();
        return rows.map((r) => ({
          entidade: "contrato",
          id: String(r.id),
          codigo: r.codigo,
          titulo: `${r.codigo} (${r.status})`,
          modulo: "contratos",
          deletado_em: r.deletado_em ? r.deletado_em.toISOString() : null,
        }));
      },
      contarDeletados: async () => (this.db ? contarDeletadosTabela(this.db, "contratos") : 0),
      restaurar: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) return null;
        if (!(await restaurarRegistroDeletado(tx, "contratos", numId))) return null;
        const row = await tx
          .selectFrom("contratos")
          .select(["id", "codigo", "status", "imovel_id"])
          .where("id", "=", numId)
          .executeTakeFirst();
        if (!row) return null;
        await this.contratosRepo.sincronizarLocacaoImovel(row.imovel_id, tx);
        return {
          entidade: "contrato",
          id: String(row.id),
          codigo: row.codigo,
          titulo: `${row.codigo} (${row.status})`,
          modulo: "contratos",
          deletado_em: null,
        };
      },
      apagarDefinitivo: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) return { encontrado: false };
        const atual = await this.contratosRepo.buscarPorId(numId, tx, { incluirDeletado: true });
        if (!atual?.deletado_em) return { encontrado: false };
        const deps = await this.contratosRepo.listarDependencias(numId, tx);
        if (deps.length > 0) return { encontrado: true, dependencias: deps };
        await purgarRegistroDefinitivo(tx, "contratos", numId);
        return { encontrado: true };
      },
    });

    this.busca.registrarProvedor({
      entidade: "contrato",
      modulo: "contratos",
      acao: "ler",
      buscar: async (termo, limite) => {
        if (!this.db) return [];
        const padrao = `%${escaparLike(termo.toLowerCase())}%`;
        const rows = await this.db
          .selectFrom("contratos as c")
          .innerJoin("imoveis as i", "i.id", "c.imovel_id")
          .select(["c.id", "c.codigo", "c.status", "i.codigo as imovel_codigo", "i.logradouro"])
          .where("c.deletado_em", "is", null)
          .where((eb) =>
            eb.or([
              eb(sql<boolean>`lower(c.codigo) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(i.codigo) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(i.logradouro) LIKE ${padrao} ESCAPE '\\'`, "=", true),
            ]),
          )
          .orderBy("c.id", "desc")
          .limit(limite)
          .execute();
        return rows.map((r) => ({
          entidade: "contrato",
          id: String(r.id),
          codigo: r.codigo,
          titulo: `${r.codigo} — ${r.imovel_codigo} (${r.logradouro})`,
          subtitulo: `Status: ${r.status}`,
          documentoMascarado: null,
          rota: `/contratos/${r.id}`,
        }));
      },
      buscarPorCodigo: async (codigoUpper) => {
        if (!this.db) return [];
        const row = await this.db
          .selectFrom("contratos as c")
          .innerJoin("imoveis as i", "i.id", "c.imovel_id")
          .select(["c.id", "c.codigo", "c.status", "i.codigo as imovel_codigo", "i.logradouro"])
          .where("c.deletado_em", "is", null)
          .where(sql`upper(c.codigo)`, "=", codigoUpper)
          .executeTakeFirst();
        return row
          ? [
              {
                entidade: "contrato",
                id: String(row.id),
                codigo: row.codigo,
                titulo: `${row.codigo} — ${row.imovel_codigo} (${row.logradouro})`,
                subtitulo: `Status: ${row.status}`,
                documentoMascarado: null,
                rota: `/contratos/${row.id}`,
              },
            ]
          : [];
      },
    });

    this.exportacoes.registrarProvedor({
      listagem: "contratos",
      modulo: "contratos",
      acao: "ler",
      titulo: "Contratos",
      colunas: [
        { chave: "codigo", titulo: "Código" },
        { chave: "status", titulo: "Status" },
        { chave: "aluguel_centavos", titulo: "Aluguel", tipo: "dinheiro" },
        { chave: "inicio", titulo: "Início", tipo: "data" },
        { chave: "fim", titulo: "Fim", tipo: "data" },
        { chave: "indice_reajuste", titulo: "Índice" },
      ],
      consultarLinhas: async (filtros) => {
        if (!this.db) return [];
        let q = this.db
          .selectFrom("contratos")
          .select(["codigo", "status", "aluguel_centavos", "inicio", "fim", "indice_reajuste"])
          .where("deletado_em", "is", null);
        if (filtros.q) {
          const padrao = `%${escaparLike(filtros.q.toLowerCase())}%`;
          q = q.where(sql<boolean>`lower(codigo) LIKE ${padrao} ESCAPE '\\'`, "=", true);
        }
        const rows = await q.orderBy("id", "desc").limit(5000).execute();
        return rows.map((r) => ({ ...r }));
      },
    });
  }
}
