import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import type { EntidadeAnexo } from "@pinciara/shared";
import type { Kysely } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { LixeiraService } from "../nucleo/lixeira/lixeira.registry.js";
import { ModulosRegistryService } from "../nucleo/modulos.registry.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";
import {
  purgarRegistroDefinitivo,
  restaurarRegistroDeletado,
} from "../shared-kernel/soft-delete.js";
import { AnexosRepository } from "./anexos.repository.js";
import { AnexosVoterService } from "./anexos.voter.js";
import { ARMAZENAMENTO_ANEXOS_TOKEN, type ArmazenamentoAnexos } from "./armazenamento.port.js";

@Injectable()
export class AnexosLixeiraProvider implements OnModuleInit {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(LixeiraService) private readonly lixeira: LixeiraService,
    @Inject(AnexosRepository) private readonly repo: AnexosRepository,
    @Inject(AnexosVoterService) private readonly voter: AnexosVoterService,
    @Inject(ModulosRegistryService) private readonly modulos: ModulosRegistryService,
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
          .select([
            "id",
            "entidade_tipo",
            "entidade_id",
            "nome_original",
            "categoria",
            "deletado_em",
            "criado_por",
          ])
          .where("deletado_em", "is not", null);
        if (!ctx.podeGerenciarModulo) {
          q = q.where("criado_por", "=", ctx.usuarioId);
        }
        const rows = await q.orderBy("deletado_em", "desc").execute();
        const cachePermitido = new Map<string, boolean>();
        const visiveis = [];
        for (const r of rows) {
          const tipo = r.entidade_tipo as EntidadeAnexo;
          let permitido = cachePermitido.get(tipo);
          if (permitido === undefined) {
            try {
              await this.voter.exigirAcessoEntidadeDona({
                entidadeTipo: tipo,
                entidadeId: r.entidade_id,
                acao: "ler",
                usuarioId: ctx.usuarioId,
                perfil: ctx.perfil,
                verificarExistenciaEntidade: false,
              });
              permitido = true;
            } catch {
              permitido = false;
            }
            cachePermitido.set(tipo, permitido);
          }
          if (permitido) {
            visiveis.push({
              entidade: "anexo",
              id: String(r.id),
              codigo: null,
              titulo: `${r.nome_original} (${r.categoria})`,
              modulo: "anexos",
              deletado_em: r.deletado_em ? r.deletado_em.toISOString() : null,
            });
          }
        }
        return visiveis;
      },
      contarDeletados: async () => {
        if (!this.db) return 0;
        const rows = await this.db
          .selectFrom("anexos")
          .select(["entidade_tipo"])
          .where("deletado_em", "is not", null)
          .execute();
        let total = 0;
        const cacheAtivo = new Map<string, boolean>();
        for (const r of rows) {
          const modulo = this.voter.obterModuloDaEntidade(r.entidade_tipo as EntidadeAnexo);
          let ativo = cacheAtivo.get(modulo);
          if (ativo === undefined) {
            ativo = await this.modulos.estaAtivo(modulo);
            cacheAtivo.set(modulo, ativo);
          }
          if (ativo) total += 1;
        }
        return total;
      },
      restaurar: async (id, tx, ctx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) return null;
        const anexo = await this.repo.buscarPorId(numId, tx, true);
        if (!anexo?.deletado_em) return null;
        if (ctx) {
          await this.voter.exigirAcessoEntidadeDona({
            entidadeTipo: anexo.entidade_tipo as EntidadeAnexo,
            entidadeId: anexo.entidade_id,
            acao: "gerenciar",
            usuarioId: ctx.usuarioId,
            perfil: ctx.perfil,
            verificarExistenciaEntidade: false,
          });
        }
        if (!(await restaurarRegistroDeletado(tx, "anexos", numId))) return null;
        return {
          entidade: "anexo",
          id: String(anexo.id),
          codigo: null,
          titulo: `${anexo.nome_original} (${anexo.categoria})`,
          modulo: "anexos",
          deletado_em: null,
        };
      },
      apagarDefinitivo: async (id, tx, ctx) => {
        const numId = Number.parseInt(id, 10);
        if (!Number.isFinite(numId)) return { encontrado: false };
        const anexo = await this.repo.buscarPorId(numId, tx, true);
        if (!anexo?.deletado_em) return { encontrado: false };
        if (ctx) {
          await this.voter.exigirAcessoEntidadeDona({
            entidadeTipo: anexo.entidade_tipo as EntidadeAnexo,
            entidadeId: anexo.entidade_id,
            acao: "gerenciar",
            usuarioId: ctx.usuarioId,
            perfil: ctx.perfil,
            verificarExistenciaEntidade: false,
          });
        }
        await purgarRegistroDefinitivo(tx, "anexos", numId);
        await this.storage.apagarArquivo(anexo.drive_file_id).catch(() => {});
        return { encontrado: true };
      },
    });
  }
}
