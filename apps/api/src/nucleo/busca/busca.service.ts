import { Inject, Injectable } from "@nestjs/common";
import {
  type AcaoPermissaoSistema,
  type ItemBuscaGlobalDto,
  mascararCpfCnpj,
  mascararCpfsCnpjsEmTexto,
  type PerfilUsuario,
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
      if (!(await this.modulos.estaAtivo(provedor.modulo))) {
        continue;
      }
      if (provedor.somenteGestor && ctx.perfil !== "gestor") {
        continue;
      }
      const permitido = await this.permissoes.temPermissao(
        ctx.perfil,
        provedor.modulo,
        provedor.acao,
      );
      if (!permitido) {
        continue;
      }

      const encontrados = await provedor.buscar(termoLimpo, limite, ctx);
      for (const item of encontrados) {
        resultados.push({
          ...item,
          titulo: mascararCpfsCnpjsEmTexto(item.titulo),
          subtitulo: item.subtitulo ? mascararCpfsCnpjsEmTexto(item.subtitulo) : null,
          documentoMascarado: item.documentoMascarado
            ? mascararCpfCnpj(item.documentoMascarado)
            : null,
        });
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
}
