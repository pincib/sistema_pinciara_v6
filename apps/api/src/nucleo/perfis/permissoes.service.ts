import { Inject, Injectable } from "@nestjs/common";
import {
  ACOES_PERMISSAO,
  type AcaoPermissaoSistema,
  DominioErro,
  MODULOS_FIN_ADM,
  PERFIS,
  type PerfilUsuario,
  perfilTemAcessoTotal,
} from "@pinciara/shared";
import { type AtorAuditoria, AuditoriaService } from "../auditoria/auditoria.service.js";
import { type ItemMatrizPermissao, PermissoesRepository } from "./permissoes.repository.js";

const MODULOS_INDICADORES_GESTOR = new Set([
  "indicador_financeiro",
  "indicador_comercial",
  "indicador_administrativo",
]);

function acoesQueSatisfazem(acaoExigida: AcaoPermissaoSistema): Set<AcaoPermissaoSistema> {
  if (acaoExigida === "ler") {
    return new Set(["ler", "escrever", "gerenciar"]);
  }
  if (acaoExigida === "escrever") {
    return new Set(["escrever", "gerenciar"]);
  }
  return new Set(["gerenciar"]);
}

const TTL_CACHE_PERMISSOES_MS = 15_000;

@Injectable()
export class PermissoesService {
  private readonly cache = new Map<string, { acoes: AcaoPermissaoSistema[]; expiraEm: number }>();

  constructor(
    @Inject(PermissoesRepository) private readonly repo: PermissoesRepository,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  invalidarCache(): void {
    this.cache.clear();
  }

  async temPermissao(
    perfil: PerfilUsuario,
    modulo: string,
    acaoExigida: AcaoPermissaoSistema,
  ): Promise<boolean> {
    if (perfil === "gestor") {
      return true;
    }
    if (
      modulo === "indicador_financeiro" ||
      modulo === "indicador_administrativo" ||
      (modulo === "indicador_comercial" && perfil !== "comercial") ||
      (perfil === "comercial" && MODULOS_FIN_ADM.has(modulo))
    ) {
      return false;
    }
    if (perfilTemAcessoTotal(perfil, modulo)) {
      return true;
    }

    const usarCache = process.env.NODE_ENV !== "test";
    const chave = `${perfil}:${modulo}`;
    const agora = Date.now();
    const emCache = usarCache ? this.cache.get(chave) : undefined;
    const permitidas =
      emCache && emCache.expiraEm > agora
        ? emCache.acoes
        : await this.repo.listarAcoesPermitidas(perfil, modulo).then((acoes) => {
            if (usarCache) {
              this.cache.set(chave, { acoes, expiraEm: agora + TTL_CACHE_PERMISSOES_MS });
            }
            return acoes;
          });
    if (permitidas.length === 0) {
      return false;
    }
    const suficientes = acoesQueSatisfazem(acaoExigida);
    return permitidas.some((acao) => suficientes.has(acao));
  }

  async obterMapaPermissoesPerfil(
    perfil: PerfilUsuario,
  ): Promise<Record<string, AcaoPermissaoSistema[]>> {
    if (perfil === "gestor") {
      return {};
    }
    const todas = await this.repo.listarTodas();
    const mapa: Record<string, Set<AcaoPermissaoSistema>> = {};
    for (const item of todas) {
      if (
        item.perfil !== perfil ||
        !item.permitido ||
        MODULOS_INDICADORES_GESTOR.has(item.modulo)
      ) {
        continue;
      }
      const conjunto = mapa[item.modulo] ?? new Set<AcaoPermissaoSistema>();
      conjunto.add(item.acao);
      if (item.acao === "gerenciar") {
        conjunto.add("escrever");
        conjunto.add("ler");
      } else if (item.acao === "escrever") {
        conjunto.add("ler");
      }
      mapa[item.modulo] = conjunto;
    }
    return Object.fromEntries(Object.entries(mapa).map(([modulo, acoes]) => [modulo, [...acoes]]));
  }

  async obterMatriz(): Promise<{
    perfis: readonly PerfilUsuario[];
    acoes: readonly AcaoPermissaoSistema[];
    itens: ItemMatrizPermissao[];
  }> {
    const itens = await this.repo.listarTodas();
    return {
      perfis: PERFIS,
      acoes: ACOES_PERMISSAO,
      itens,
    };
  }

  async atualizarMatriz(
    itens: readonly ItemMatrizPermissao[],
    ator: AtorAuditoria = {},
  ): Promise<{
    perfis: readonly PerfilUsuario[];
    acoes: readonly AcaoPermissaoSistema[];
    itens: ItemMatrizPermissao[];
  }> {
    for (const item of itens) {
      if (item.perfil === "gestor") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Permissões do gestor são fixas e não podem ser editadas",
        );
      }
      if (MODULOS_INDICADORES_GESTOR.has(item.modulo) && item.permitido) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Dashboards gerenciais são exclusivos do perfil gestor",
        );
      }
    }

    const db = this.repo.exigirBanco();
    await db.transaction().execute(async (tx) => {
      await this.repo.gravarItens(itens, tx);
      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "matriz_permissoes",
        entidadeId: null,
        antes: null,
        depois: { itens },
      });
    });

    this.invalidarCache();
    return this.obterMatriz();
  }
}
