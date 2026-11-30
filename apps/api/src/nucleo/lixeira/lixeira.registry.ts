import { Inject, Injectable } from "@nestjs/common";
import {
  DominioErro,
  type ItemLixeiraDto,
  MODULOS_FIN_ADM,
  type PerfilUsuario,
  perfilTemAcessoTotal,
} from "@pinciara/shared";
import type { Kysely, Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";
import { type AtorAuditoria, AuditoriaService } from "../auditoria/auditoria.service.js";
import { ModulosRegistryService } from "../modulos.registry.js";
import { PermissoesService } from "../perfis/permissoes.service.js";

export interface ContextoLixeiraUsuario {
  usuarioId: number;
  perfil: PerfilUsuario;
  podeGerenciarModulo: boolean;
}

export interface ResultadoApagarLixeira {
  encontrado: boolean;
  dependencias?: string[];
}

export interface ProvedorLixeiraEntidade {
  entidade: string;
  modulo: string;
  somenteGestor?: boolean;
  listarDeletados(ctx: ContextoLixeiraUsuario): Promise<ItemLixeiraDto[]>;
  contarDeletados(): Promise<number>;
  restaurar(
    id: string,
    tx: Transaction<BancoDados>,
    ctx?: ContextoLixeiraUsuario,
  ): Promise<ItemLixeiraDto | null>;
  apagarDefinitivo(
    id: string,
    tx: Transaction<BancoDados>,
    ctx?: ContextoLixeiraUsuario,
  ): Promise<ResultadoApagarLixeira>;
}

@Injectable()
export class LixeiraService {
  private readonly provedores = new Map<string, ProvedorLixeiraEntidade>();

  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(PermissoesService) private readonly permissoes: PermissoesService,
    @Inject(ModulosRegistryService) private readonly modulos: ModulosRegistryService,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  private exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível em LixeiraService");
    }
    return this.db;
  }

  registrarProvedor(provedor: ProvedorLixeiraEntidade): void {
    this.provedores.set(provedor.entidade, provedor);
  }

  private async podeGerenciar(
    perfil: PerfilUsuario,
    provedor: ProvedorLixeiraEntidade,
  ): Promise<boolean> {
    if (provedor.somenteGestor && !perfilTemAcessoTotal(perfil, provedor.modulo)) {
      return false;
    }
    return this.permissoes.temPermissao(perfil, provedor.modulo, "gerenciar");
  }

  private exigirProvedor(entidade: string): ProvedorLixeiraEntidade {
    const provedor = this.provedores.get(entidade);
    if (!provedor) {
      throw new DominioErro("NAO_ENCONTRADO", `Entidade de lixeira desconhecida: ${entidade}`);
    }
    return provedor;
  }

  async listar(
    usuario: { id: number; perfil: PerfilUsuario },
    entidade?: string,
  ): Promise<ItemLixeiraDto[]> {
    const listaProvedores = entidade
      ? this.provedores.has(entidade)
        ? [this.exigirProvedor(entidade)]
        : []
      : [...this.provedores.values()];

    const acumulado: ItemLixeiraDto[] = [];
    for (const provedor of listaProvedores) {
      if (!(await this.modulos.estaAtivo(provedor.modulo))) {
        continue;
      }
      if (provedor.somenteGestor && !perfilTemAcessoTotal(usuario.perfil, provedor.modulo)) {
        continue;
      }
      if (usuario.perfil === "comercial" && MODULOS_FIN_ADM.has(provedor.modulo)) {
        continue;
      }
      const podeGerenciarModulo = await this.podeGerenciar(usuario.perfil, provedor);
      const itens = await provedor.listarDeletados({
        usuarioId: usuario.id,
        perfil: usuario.perfil,
        podeGerenciarModulo,
      });
      acumulado.push(...itens);
    }

    return acumulado.sort((a, b) => (b.deletado_em ?? "").localeCompare(a.deletado_em ?? ""));
  }

  async restaurar(
    entidade: string,
    id: string,
    ator: AtorAuditoria & { perfil: PerfilUsuario },
  ): Promise<ItemLixeiraDto> {
    const provedor = this.exigirProvedor(entidade);
    if (!(await this.modulos.estaAtivo(provedor.modulo))) {
      throw new DominioErro("NAO_ENCONTRADO", "Módulo desativado");
    }
    const permitido = await this.podeGerenciar(ator.perfil, provedor);
    if (!permitido) {
      throw new DominioErro("SEM_PERMISSAO", "Sem permissão para restaurar este item");
    }

    const ctx: ContextoLixeiraUsuario = {
      usuarioId: ator.usuarioId ?? 0,
      perfil: ator.perfil,
      podeGerenciarModulo: true,
    };

    const db = this.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const restaurado = await provedor.restaurar(id, tx, ctx);
      if (!restaurado) {
        throw new DominioErro("NAO_ENCONTRADO", "Item não encontrado na lixeira");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: `lixeira:${entidade}`,
        entidadeId: id,
        antes: { na_lixeira: true },
        depois: { restaurado: true, codigo: restaurado.codigo },
      });

      return restaurado;
    });
  }

  async apagarDefinitivo(
    entidade: string,
    id: string,
    ator: AtorAuditoria & { perfil: PerfilUsuario },
  ): Promise<void> {
    const provedor = this.exigirProvedor(entidade);
    if (!(await this.modulos.estaAtivo(provedor.modulo))) {
      throw new DominioErro("NAO_ENCONTRADO", "Módulo desativado");
    }
    const permitido = await this.podeGerenciar(ator.perfil, provedor);
    if (!permitido) {
      throw new DominioErro("SEM_PERMISSAO", "Sem permissão para apagar este item definitivamente");
    }

    const ctx: ContextoLixeiraUsuario = {
      usuarioId: ator.usuarioId ?? 0,
      perfil: ator.perfil,
      podeGerenciarModulo: true,
    };

    const db = this.exigirBanco();
    await db.transaction().execute(async (tx) => {
      const res = await provedor.apagarDefinitivo(id, tx, ctx);
      if (!res.encontrado) {
        throw new DominioErro("NAO_ENCONTRADO", "Item não encontrado na lixeira");
      }
      if (res.dependencias && res.dependencias.length > 0) {
        throw new DominioErro(
          "DEPENDENCIA",
          `Não é possível apagar definitivamente: há dependências (${res.dependencias.join(", ")})`,
          { detalhes: { dependencias: res.dependencias } },
        );
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "apagar",
        entidade: `lixeira:${entidade}`,
        entidadeId: id,
        antes: { na_lixeira: true },
        depois: null,
      });
    });
  }

  async esvaziar(
    confirmarContagem: number,
    ator: AtorAuditoria & { usuarioId: number; perfil: PerfilUsuario },
  ): Promise<{
    removidos: number;
    mantidosPorDependencia: Array<{ entidade: string; id: string; dependencias: string[] }>;
  }> {
    let totalAtual = 0;
    const ativos: ProvedorLixeiraEntidade[] = [];
    for (const provedor of this.provedores.values()) {
      if (
        (await this.modulos.estaAtivo(provedor.modulo)) &&
        (await this.podeGerenciar(ator.perfil, provedor))
      ) {
        ativos.push(provedor);
        totalAtual += await provedor.contarDeletados();
      }
    }

    if (confirmarContagem !== totalAtual) {
      throw new DominioErro(
        "REGRA_NEGOCIO",
        `Confirmação divergente: a lixeira possui ${totalAtual} item(ns), informado ${confirmarContagem}`,
        { detalhes: { totalAtual } },
      );
    }

    const db = this.exigirBanco();
    return db.transaction().execute(async (tx) => {
      let removidos = 0;
      const mantidosPorDependencia: Array<{
        entidade: string;
        id: string;
        dependencias: string[];
      }> = [];

      for (const provedor of ativos) {
        const ctx: ContextoLixeiraUsuario = {
          usuarioId: ator.usuarioId,
          perfil: ator.perfil,
          podeGerenciarModulo: true,
        };
        const itens = await provedor.listarDeletados(ctx);
        for (const item of itens) {
          const res = await provedor.apagarDefinitivo(item.id, tx, ctx);
          if (res.dependencias && res.dependencias.length > 0) {
            mantidosPorDependencia.push({
              entidade: provedor.entidade,
              id: item.id,
              dependencias: res.dependencias,
            });
          } else if (res.encontrado) {
            removidos += 1;
          }
        }
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId,
        ip: ator.ip ?? null,
        acao: "apagar",
        entidade: "lixeira",
        entidadeId: null,
        antes: { total: totalAtual },
        depois: { removidos, mantidosPorDependencia },
      });

      return { removidos, mantidosPorDependencia };
    });
  }
}
