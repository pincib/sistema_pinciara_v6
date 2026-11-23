import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { ExportacoesService } from "../nucleo/exportacoes/exportacoes.service.js";
import { escaparLike } from "../shared-kernel/banco.js";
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
          const padrao = `%${escaparLike(filtros.q.toLowerCase())}%`;
          q = q.where((eb) =>
            eb.or([
              eb(sql<boolean>`lower(cb.competencia) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(c.codigo) LIKE ${padrao} ESCAPE '\\'`, "=", true),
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
          const padrao = `%${escaparLike(filtros.q.toLowerCase())}%`;
          q = q.where((eb) =>
            eb.or([
              eb(sql<boolean>`lower(competencia) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(tipo) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(categoria) LIKE ${padrao} ESCAPE '\\'`, "=", true),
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

    this.exportacoes.registrarProvedor({
      listagem: "repasses",
      modulo: "financeiro",
      acao: "ler",
      titulo: "Repasses a Proprietários",
      colunas: [
        { chave: "competencia", titulo: "Competência" },
        { chave: "proprietario_nome", titulo: "Proprietário" },
        { chave: "status", titulo: "Status" },
        { chave: "previsto_para", titulo: "Previsão", tipo: "data" },
        { chave: "base_centavos", titulo: "Base", tipo: "dinheiro" },
        { chave: "taxa_administracao_centavos", titulo: "Taxa Adm", tipo: "dinheiro" },
        { chave: "irrf_centavos", titulo: "IRRF", tipo: "dinheiro" },
        { chave: "valor_liquido_centavos", titulo: "Líquido", tipo: "dinheiro" },
      ],
      consultarLinhas: async (filtros) => {
        if (!this.db) return [];
        let q = this.db
          .selectFrom("repasses as r")
          .innerJoin("cobrancas as cb", "cb.id", "r.cobranca_id")
          .innerJoin("pessoas as p", "p.id", "r.proprietario_pessoa_id")
          .select([
            "cb.competencia",
            "p.nome as proprietario_nome",
            "r.status",
            "r.previsto_para",
            "r.base_centavos",
            "r.taxa_administracao_centavos",
            "r.irrf_centavos",
            "r.valor_liquido_centavos",
          ]);
        if (filtros.q) {
          const padrao = `%${escaparLike(filtros.q.toLowerCase())}%`;
          q = q.where((eb) =>
            eb.or([
              eb(sql<boolean>`lower(cb.competencia) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(p.nome) LIKE ${padrao} ESCAPE '\\'`, "=", true),
            ]),
          );
        }
        const rows = await q
          .orderBy("r.previsto_para", "desc")
          .orderBy("r.id", "desc")
          .limit(5000)
          .execute();
        return rows.map((r) => ({ ...r }));
      },
    });
  }
}
