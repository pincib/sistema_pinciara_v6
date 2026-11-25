import { Inject, Injectable } from "@nestjs/common";
import {
  type AcaoPermissaoSistema,
  type ItemBuscaGlobalDto,
  mascararCpfCnpj,
  mascararCpfsCnpjsEmTexto,
  type PerfilUsuario,
  perfilTemAcessoTotal,
} from "@pinciara/shared";
import { ModulosRegistryService } from "../modulos.registry.js";
import { PermissoesService } from "../perfis/permissoes.service.js";

export interface ContextoBuscaUsuario {
  usuarioId: number;
  perfil: PerfilUsuario;
}

export interface ProvedorBuscaEntidade {
  entidade: string;
  modulo: string;
  acao: AcaoPermissaoSistema;
  somenteGestor?: boolean;
  buscar(termo: string, limite: number, ctx: ContextoBuscaUsuario): Promise<ItemBuscaGlobalDto[]>;
  buscarPorCodigo?(codigoUpper: string, ctx: ContextoBuscaUsuario): Promise<ItemBuscaGlobalDto[]>;
}

@Injectable()
export class BuscaService {
  private readonly provedores = new Map<string, ProvedorBuscaEntidade>();

  constructor(
    @Inject(PermissoesService) private readonly permissoes: PermissoesService,
    @Inject(ModulosRegistryService) private readonly modulos: ModulosRegistryService,
  ) {}

  registrarProvedor(provedor: ProvedorBuscaEntidade): void {
    this.provedores.set(provedor.entidade, provedor);
  }

  private async provedorAcessivel(
    provedor: ProvedorBuscaEntidade,
    ctx: ContextoBuscaUsuario,
  ): Promise<boolean> {
    if (!(await this.modulos.estaAtivo(provedor.modulo))) {
      return false;
    }
    if (provedor.somenteGestor && !perfilTemAcessoTotal(ctx.perfil, provedor.modulo)) {
      return false;
    }
    return this.permissoes.temPermissao(ctx.perfil, provedor.modulo, provedor.acao);
  }

  private mascararItem(item: ItemBuscaGlobalDto): ItemBuscaGlobalDto {
    return {
      ...item,
      titulo: mascararCpfsCnpjsEmTexto(item.titulo),
      subtitulo: item.subtitulo ? mascararCpfsCnpjsEmTexto(item.subtitulo) : null,
      documentoMascarado: item.documentoMascarado ? mascararCpfCnpj(item.documentoMascarado) : null,
    };
  }

  async buscar(
    termo: string,
    limite: number,
    ctx: ContextoBuscaUsuario,
  ): Promise<ItemBuscaGlobalDto[]> {
    const termoLimpo = termo.trim();
    if (!termoLimpo) {
      return [];
    }

    const resultados: ItemBuscaGlobalDto[] = [];
    for (const provedor of this.provedores.values()) {
      if (!(await this.provedorAcessivel(provedor, ctx))) {
        continue;
      }

      const encontrados = await provedor.buscar(termoLimpo, limite, ctx);
      for (const item of encontrados) {
        resultados.push(this.mascararItem(item));
      }
    }

    const termoUpper = termoLimpo.toUpperCase();
    resultados.sort((a, b) => {
      const aExato = a.codigo?.toUpperCase() === termoUpper ? 0 : 1;
      const bExato = b.codigo?.toUpperCase() === termoUpper ? 0 : 1;
      return aExato - bExato;
    });

    return resultados.slice(0, limite);
  }

  async buscarPorCodigo(codigo: string, ctx: ContextoBuscaUsuario): Promise<ItemBuscaGlobalDto[]> {
    const codigoLimpo = codigo.trim();
    if (!codigoLimpo) {
      return [];
    }
    const codigoUpper = codigoLimpo.toUpperCase();

    const resultados: ItemBuscaGlobalDto[] = [];
    for (const provedor of this.provedores.values()) {
      if (!(await this.provedorAcessivel(provedor, ctx))) {
        continue;
      }

      const encontrados = provedor.buscarPorCodigo
        ? await provedor.buscarPorCodigo(codigoUpper, ctx)
        : (await provedor.buscar(codigoLimpo, 10, ctx)).filter(
            (item) => item.codigo?.toUpperCase() === codigoUpper,
          );

      for (const item of encontrados) {
        resultados.push(this.mascararItem(item));
      }
    }

    return resultados;
  }
}
