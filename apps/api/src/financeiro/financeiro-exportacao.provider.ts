import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { ExportacoesService } from "../nucleo/exportacoes/exportacoes.service.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";

@Injectable()
export class FinanceiroExportacaoProvider implements OnModuleInit {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(ExportacoesService) private readonly exportacoes: ExportacoesService,
  ) {}

  onModuleInit(): void {
    this.exportacoes.registrarProvedor({
      listagem: "cobrancas",
      modulo: "financeiro",
      acao: "ler",
      titulo: "Cobranças",
      colunas: [
        { chave: "competencia", titulo: "Competência" },
        { chave: "contrato_codigo", titulo: "Contrato" },
        { chave: "status", titulo: "Status" },
        { chave: "vencimento", titulo: "Vencimento", tipo: "data" },
        { chave: "valor_centavos", titulo: "Valor", tipo: "dinheiro" },
      ],
      consultarLinhas: async (filtros) => {
        if (!this.db) return [];
        let q = this.db
          .selectFrom("cobrancas as cb")
          .innerJoin("contratos as c", "c.id", "cb.contrato_id")
          .select([
            "cb.competencia",
            "c.codigo as contrato_codigo",
            "cb.status",
            "cb.vencimento_efetivo as vencimento",
            "cb.valor_nominal_centavos as valor_centavos",
          ]);
        if (filtros.q) {
          const padrao = `%${filtros.q.toLowerCase()}%`;
          q = q.where((eb) =>
            eb.or([
              eb(sql<boolean>`lower(cb.competencia) LIKE ${padrao}`, "=", true),
              eb(sql<boolean>`lower(c.codigo) LIKE ${padrao}`, "=", true),
            ]),
          );
        }
        const rows = await q
          .orderBy("cb.competencia", "desc")
          .orderBy("cb.id", "desc")
          .limit(5000)
          .execute();
        return rows.map((r) => ({ ...r }));
      },
    });

    this.exportacoes.registrarProvedor({
      listagem: "razao",
      modulo: "financeiro",
      acao: "ler",
      titulo: "Razão Financeiro",
      colunas: [
        { chave: "seq", titulo: "Seq" },
        { chave: "data", titulo: "Data", tipo: "data" },
        { chave: "competencia", titulo: "Competência" },
        { chave: "tipo", titulo: "Tipo" },
        { chave: "categoria", titulo: "Categoria" },
        { chave: "valor_centavos", titulo: "Valor", tipo: "dinheiro" },
        { chave: "saldo_acumulado_centavos", titulo: "Saldo Acumulado", tipo: "dinheiro" },
      ],
      consultarLinhas: async (filtros) => {
        if (!this.db) return [];
        let q = this.db
          .selectFrom("razao")
          .select([
            "seq",
            "data",
            "competencia",
            "tipo",
            "categoria",
            "valor_centavos",
            "saldo_acumulado_centavos",
          ]);
        if (filtros.q) {
          const padrao = `%${filtros.q.toLowerCase()}%`;
          q = q.where((eb) =>
            eb.or([
              eb(sql<boolean>`lower(competencia) LIKE ${padrao}`, "=", true),
              eb(sql<boolean>`lower(tipo) LIKE ${padrao}`, "=", true),
              eb(sql<boolean>`lower(categoria) LIKE ${padrao}`, "=", true),
            ]),
          );
        }
        const rows = await q.orderBy("seq", "desc").limit(5000).execute();
        return rows.map((r) => ({
          seq: r.seq.toString(),
          data: r.data,
          competencia: r.competencia,
          tipo: r.tipo,
          categoria: r.categoria,
          valor_centavos: r.valor_centavos,
          saldo_acumulado_centavos: r.saldo_acumulado_centavos,
        }));
      },
    });
  }
}
