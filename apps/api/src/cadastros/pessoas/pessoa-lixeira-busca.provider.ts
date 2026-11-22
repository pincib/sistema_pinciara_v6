import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { BuscaService } from "../../nucleo/busca/busca.service.js";
import { LixeiraService } from "../../nucleo/lixeira/lixeira.registry.js";
import { escaparLike } from "../../shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";
import {
  contarDeletadosTabela,
  purgarRegistroDefinitivo,
  restaurarRegistroDeletado,
} from "../../shared-kernel/soft-delete.js";
import { PessoasRepository } from "./pessoas.repository.js";

@Injectable()
export class PessoaLixeiraBuscaProvider implements OnModuleInit {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(LixeiraService) private readonly lixeira: LixeiraService,
    @Inject(BuscaService) private readonly busca: BuscaService,
    @Inject(PessoasRepository) private readonly pessoasRepo: PessoasRepository,
  ) {}

  onModuleInit(): void {
    this.lixeira.registrarProvedor({
      entidade: "pessoa",
      modulo: "cadastros",
      listarDeletados: async (ctx) => {
        if (!this.db) {
          return [];
        }
        let q = this.db
          .selectFrom("pessoas")
          .select(["id", "codigo", "nome", "deletado_em", "criado_por"])
          .where("deletado_em", "is not", null);
        if (!ctx.podeGerenciarModulo) {
          q = q.where("criado_por", "=", ctx.usuarioId);
        }
        const rows = await q.orderBy("deletado_em", "desc").execute();
        return rows.map((r) => ({
          entidade: "pessoa",
          id: String(r.id),
          codigo: r.codigo,
          titulo: r.nome,
          modulo: "cadastros",
          deletado_em: r.deletado_em ? r.deletado_em.toISOString() : null,
        }));
      },
      contarDeletados: async () => {
        if (!this.db) {
          return 0;
        }
        return contarDeletadosTabela(this.db, "pessoas");
      },
      restaurar: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) {
          return null;
        }
        const ok = await restaurarRegistroDeletado(tx, "pessoas", numId);
        if (!ok) {
          return null;
        }
        const row = await tx
          .selectFrom("pessoas")
          .select(["id", "codigo", "nome"])
          .where("id", "=", numId)
          .executeTakeFirst();
        return row
          ? {
              entidade: "pessoa",
              id: String(row.id),
              codigo: row.codigo,
              titulo: row.nome,
              modulo: "cadastros",
              deletado_em: null,
            }
          : null;
      },
      apagarDefinitivo: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) {
          return { encontrado: false };
        }
        const atual = await this.pessoasRepo.buscarPorId(numId, tx, true);
        if (!atual?.deletado_em) {
          return { encontrado: false };
        }
        const deps = await this.pessoasRepo.listarDependencias(numId, tx);
        if (deps.length > 0) {
          return { encontrado: true, dependencias: deps };
        }
        await purgarRegistroDefinitivo(tx, "pessoas", numId);
        return { encontrado: true };
      },
    });

    this.busca.registrarProvedor({
      entidade: "pessoa",
      modulo: "cadastros",
      acao: "ler",
      buscar: async (termo, limite) => {
        if (!this.db) {
          return [];
        }
        const padrao = `%${escaparLike(termo.toLowerCase())}%`;
        const rows = await this.db
          .selectFrom("pessoas")
          .select(["id", "codigo", "nome", "cpf_cnpj", "papel_principal", "pendente"])
          .where("deletado_em", "is", null)
          .where((eb) =>
            eb.or([
              eb(sql<boolean>`lower(codigo) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(nome) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`coalesce(cpf_cnpj, '') LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(coalesce(email, '')) LIKE ${padrao} ESCAPE '\\'`, "=", true),
            ]),
          )
          .orderBy("id", "desc")
          .limit(limite)
          .execute();
        return rows.map((r) => ({
          entidade: "pessoa",
          id: String(r.id),
          codigo: r.codigo,
          titulo: r.nome,
          subtitulo: `${r.codigo} • ${r.papel_principal}`,
          documentoMascarado: r.cpf_cnpj,
          rota: `/cadastros/pessoas/${r.id}`,
          ...(r.pendente ? { pendente: true } : {}),
        }));
      },
      buscarPorCodigo: async (codigoUpper) => {
        if (!this.db) {
          return [];
        }
        const row = await this.db
          .selectFrom("pessoas")
          .select(["id", "codigo", "nome", "cpf_cnpj", "papel_principal", "pendente"])
          .where("deletado_em", "is", null)
          .where(sql`upper(codigo)`, "=", codigoUpper)
          .executeTakeFirst();
        return row
          ? [
              {
                entidade: "pessoa",
                id: String(row.id),
                codigo: row.codigo,
                titulo: row.nome,
                subtitulo: `${row.codigo} • ${row.papel_principal}`,
                documentoMascarado: row.cpf_cnpj,
                rota: `/cadastros/pessoas/${row.id}`,
                ...(row.pendente ? { pendente: true } : {}),
              },
            ]
          : [];
      },
    });
  }
}
