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
import { EdificiosRepository } from "../edificios/edificios.repository.js";
import { ImoveisRepository } from "./imoveis.repository.js";

@Injectable()
export class EdificioImovelLixeiraBuscaProvider implements OnModuleInit {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(LixeiraService) private readonly lixeira: LixeiraService,
    @Inject(BuscaService) private readonly busca: BuscaService,
    @Inject(EdificiosRepository) private readonly edificiosRepo: EdificiosRepository,
    @Inject(ImoveisRepository) private readonly imoveisRepo: ImoveisRepository,
  ) {}

  onModuleInit(): void {
    this.lixeira.registrarProvedor({
      entidade: "edificio",
      modulo: "cadastros",
      listarDeletados: async (ctx) => {
        if (!this.db) return [];
        let q = this.db
          .selectFrom("edificios")
          .select(["id", "codigo", "nome", "deletado_em", "criado_por"])
          .where("deletado_em", "is not", null);
        if (!ctx.podeGerenciarModulo) {
          q = q.where("criado_por", "=", ctx.usuarioId);
        }
        const rows = await q.orderBy("deletado_em", "desc").execute();
        return rows.map((r) => ({
          entidade: "edificio",
          id: String(r.id),
          codigo: r.codigo,
          titulo: r.nome,
          modulo: "cadastros",
          deletado_em: r.deletado_em ? r.deletado_em.toISOString() : null,
        }));
      },
      contarDeletados: async () => (this.db ? contarDeletadosTabela(this.db, "edificios") : 0),
      restaurar: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) return null;
        if (!(await restaurarRegistroDeletado(tx, "edificios", numId))) return null;
        const row = await tx
          .selectFrom("edificios")
          .select(["id", "codigo", "nome"])
          .where("id", "=", numId)
          .executeTakeFirst();
        return row
          ? {
              entidade: "edificio",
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
        if (!Number.isFinite(numId)) return { encontrado: false };
        const ed = await this.edificiosRepo.buscarPorId(numId, tx, true);
        if (!ed?.deletado_em) return { encontrado: false };
        const qtd = await this.edificiosRepo.contarImoveisVinculados(numId, tx);
        if (qtd > 0) return { encontrado: true, dependencias: [`${qtd} imóvel(is) vinculado(s)`] };
        await purgarRegistroDefinitivo(tx, "edificios", numId);
        return { encontrado: true };
      },
    });

    this.lixeira.registrarProvedor({
      entidade: "imovel",
      modulo: "cadastros",
      listarDeletados: async (ctx) => {
        if (!this.db) return [];
        let q = this.db
          .selectFrom("imoveis")
          .select(["id", "codigo", "logradouro", "numero", "deletado_em", "criado_por"])
          .where("deletado_em", "is not", null);
        if (!ctx.podeGerenciarModulo) {
          q = q.where("criado_por", "=", ctx.usuarioId);
        }
        const rows = await q.orderBy("deletado_em", "desc").execute();
        return rows.map((r) => ({
          entidade: "imovel",
          id: String(r.id),
          codigo: r.codigo,
          titulo: `${r.codigo} — ${r.logradouro}, ${r.numero}`,
          modulo: "cadastros",
          deletado_em: r.deletado_em ? r.deletado_em.toISOString() : null,
        }));
      },
      contarDeletados: async () => (this.db ? contarDeletadosTabela(this.db, "imoveis") : 0),
      restaurar: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) return null;
        if (!(await restaurarRegistroDeletado(tx, "imoveis", numId))) return null;
        const row = await tx
          .selectFrom("imoveis")
          .select(["id", "codigo", "logradouro", "numero"])
          .where("id", "=", numId)
          .executeTakeFirst();
        return row
          ? {
              entidade: "imovel",
              id: String(row.id),
              codigo: row.codigo,
              titulo: `${row.codigo} — ${row.logradouro}, ${row.numero}`,
              modulo: "cadastros",
              deletado_em: null,
            }
          : null;
      },
      apagarDefinitivo: async (id, tx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) return { encontrado: false };
        const im = await this.imoveisRepo.buscarPorId(numId, tx, { incluirDeletado: true });
        if (!im?.deletado_em) return { encontrado: false };
        const deps = await this.imoveisRepo.listarDependencias(numId, tx);
        if (deps.length > 0) return { encontrado: true, dependencias: deps };
        await purgarRegistroDefinitivo(tx, "imoveis", numId);
        return { encontrado: true };
      },
    });

    this.busca.registrarProvedor({
      entidade: "edificio",
      modulo: "cadastros",
      acao: "ler",
      buscar: async (termo, limite) => {
        if (!this.db) return [];
        const padrao = `%${escaparLike(termo.toLowerCase())}%`;
        const rows = await this.db
          .selectFrom("edificios")
          .select(["id", "codigo", "nome", "endereco"])
          .where("deletado_em", "is", null)
          .where((eb) =>
            eb.or([
              eb(sql<boolean>`lower(codigo) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(nome) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(endereco) LIKE ${padrao} ESCAPE '\\'`, "=", true),
            ]),
          )
          .orderBy("id", "desc")
          .limit(limite)
          .execute();
        return rows.map((r) => ({
          entidade: "edificio",
          id: String(r.id),
          codigo: r.codigo,
          titulo: r.nome,
          subtitulo: `${r.codigo} • ${r.endereco}`,
          documentoMascarado: null,
          rota: `/cadastros/edificios/${r.id}`,
        }));
      },
      buscarPorCodigo: async (codigoUpper) => {
        if (!this.db) return [];
        const row = await this.db
          .selectFrom("edificios")
          .select(["id", "codigo", "nome", "endereco"])
          .where("deletado_em", "is", null)
          .where(sql`upper(codigo)`, "=", codigoUpper)
          .executeTakeFirst();
        return row
          ? [
              {
                entidade: "edificio",
                id: String(row.id),
                codigo: row.codigo,
                titulo: row.nome,
                subtitulo: `${row.codigo} • ${row.endereco}`,
                documentoMascarado: null,
                rota: `/cadastros/edificios/${row.id}`,
              },
            ]
          : [];
      },
    });

    this.busca.registrarProvedor({
      entidade: "imovel",
      modulo: "cadastros",
      acao: "ler",
      buscar: async (termo, limite) => {
        if (!this.db) return [];
        const padrao = `%${escaparLike(termo.toLowerCase())}%`;
        const rows = await this.db
          .selectFrom("imoveis")
          .select(["id", "codigo", "logradouro", "numero", "bairro", "cidade", "pendente"])
          .where("deletado_em", "is", null)
          .where((eb) =>
            eb.or([
              eb(sql<boolean>`lower(codigo) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(logradouro) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(coalesce(bairro, '')) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(sql<boolean>`lower(cidade) LIKE ${padrao} ESCAPE '\\'`, "=", true),
              eb(
                sql<boolean>`EXISTS (SELECT 1 FROM public.imoveis_codigos_historico h WHERE h.imovel_id = imoveis.id AND lower(h.codigo) LIKE ${padrao} ESCAPE '\\')`,
                "=",
                true,
              ),
            ]),
          )
          .orderBy("id", "desc")
          .limit(limite)
          .execute();
        return rows.map((r) => ({
          entidade: "imovel",
          id: String(r.id),
          codigo: r.codigo,
          titulo: `${r.codigo} — ${r.logradouro}, ${r.numero}`,
          subtitulo: [r.bairro, r.cidade].filter(Boolean).join(" • ") || null,
          documentoMascarado: null,
          rota: `/cadastros/imoveis/${r.id}`,
          ...(r.pendente ? { pendente: true } : {}),
        }));
      },
      buscarPorCodigo: async (codigoUpper) => {
        if (!this.db) return [];
        const rows = await this.db
          .selectFrom("imoveis")
          .select(["id", "codigo", "logradouro", "numero", "bairro", "cidade", "pendente"])
          .where("deletado_em", "is", null)
          .where((eb) =>
            eb.or([
              eb(sql`upper(codigo)`, "=", codigoUpper),
              eb(
                sql<boolean>`EXISTS (SELECT 1 FROM public.imoveis_codigos_historico h WHERE h.imovel_id = imoveis.id AND upper(h.codigo) = ${codigoUpper})`,
                "=",
                true,
              ),
            ]),
          )
          .execute();
        return rows.map((r) => ({
          entidade: "imovel",
          id: String(r.id),
          codigo: r.codigo,
          titulo: `${r.codigo} — ${r.logradouro}, ${r.numero}`,
          subtitulo: [r.bairro, r.cidade].filter(Boolean).join(" • ") || null,
          documentoMascarado: null,
          rota: `/cadastros/imoveis/${r.id}`,
          ...(r.pendente ? { pendente: true } : {}),
        }));
      },
    });
  }
}
