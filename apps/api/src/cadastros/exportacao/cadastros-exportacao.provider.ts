import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import { mascararCpfCnpj } from "@pinciara/shared";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { ExportacoesService } from "../../nucleo/exportacoes/exportacoes.service.js";
import { escaparLike } from "../../shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";

const LIMITE_EXPORTACAO = 5000;

@Injectable()
export class CadastrosExportacaoProvider implements OnModuleInit {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(ExportacoesService) private readonly exportacoes: ExportacoesService,
  ) {}

  onModuleInit(): void {
    this.exportacoes.registrarProvedor({
      listagem: "pessoas",
      modulo: "cadastros",
      acao: "ler",
      titulo: "Pessoas",
      colunas: [
        { chave: "codigo", titulo: "Código" },
        { chave: "tipo_pessoa", titulo: "Tipo" },
        { chave: "nome", titulo: "Nome" },
        { chave: "cpf_cnpj_mascarado", titulo: "CPF/CNPJ (mascarado)" },
        { chave: "papel_principal", titulo: "Papel principal" },
        { chave: "email", titulo: "E-mail" },
        { chave: "pendente", titulo: "Pendente", tipo: "booleano" },
      ],
      consultarLinhas: async (filtros) => {
        if (!this.db) return [];
        let q = this.db
          .selectFrom("pessoas")
          .select([
            "codigo",
            "tipo_pessoa",
            "nome",
            "cpf_cnpj",
            "papel_principal",
            "email",
            "pendente",
          ])
          .where("deletado_em", "is", null);

        if (filtros.pendente !== undefined) {
          q = q.where("pendente", "=", filtros.pendente);
        }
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
          tipo_pessoa: r.tipo_pessoa,
          nome: r.nome,
          cpf_cnpj_mascarado: r.cpf_cnpj ? mascararCpfCnpj(r.cpf_cnpj) : "",
          papel_principal: r.papel_principal,
          email: r.email ?? "",
          pendente: r.pendente,
        }));
      },
    });

    this.exportacoes.registrarProvedor({
      listagem: "imoveis",
      modulo: "cadastros",
      acao: "ler",
      titulo: "Imóveis",
      colunas: [
        { chave: "codigo", titulo: "Código" },
        { chave: "tipo_imovel", titulo: "Tipo" },
        { chave: "logradouro", titulo: "Logradouro" },
        { chave: "numero", titulo: "Número" },
        { chave: "cidade", titulo: "Cidade" },
        { chave: "pretensao", titulo: "Pretensão" },
        { chave: "locado", titulo: "Locado", tipo: "booleano" },
        { chave: "pendente", titulo: "Pendente", tipo: "booleano" },
      ],
      consultarLinhas: async (filtros) => {
        if (!this.db) return [];
        let q = this.db
          .selectFrom("imoveis")
          .select([
            "codigo",
            "tipo_imovel",
            "logradouro",
            "numero",
            "cidade",
            "pretensao",
            "locado",
            "pendente",
          ])
          .where("deletado_em", "is", null);

        if (filtros.pendente !== undefined) {
          q = q.where("pendente", "=", filtros.pendente);
        }
        if (filtros.q) {
          const padrao = `%${escaparLike(filtros.q.toLowerCase())}%`;
          q = q.where((eb) =>
            eb.or([
              eb(sql<boolean>`lower(codigo) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(logradouro) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(cidade) LIKE ${padrao} ESCAPE '\\'`, "=", true),
            ]),
          );
        }

        const rows = await q.orderBy("id", "desc").limit(LIMITE_EXPORTACAO).execute();
        return rows.map((r) => ({ ...r }));
      },
    });
  }
}
