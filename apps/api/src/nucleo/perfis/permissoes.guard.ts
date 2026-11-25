import { type CanActivate, type ExecutionContext, Inject, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { DominioErro } from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../auth/sessao.guard.js";
import {
  CHAVE_PERMISSAO_ROTA,
  CHAVE_SOMENTE_GESTOR,
  type DeclaracaoPermissao,
} from "../modulos.registry.js";
import { PermissoesService } from "./permissoes.service.js";

@Injectable()
export class PermissoesGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(PermissoesService) private readonly permissoes: PermissoesService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const handler = context.getHandler();
    const classe = context.getClass();

    const permissao = this.reflector.getAllAndOverride<DeclaracaoPermissao | undefined>(
      CHAVE_PERMISSAO_ROTA,
      [handler, classe],
    );
    if (!permissao) {
      throw new DominioErro("SEM_PERMISSAO", "Rota sem permissão declarada");
    }

    if (permissao.tipo === "publica" || permissao.tipo === "sessao" || permissao.tipo === "cron") {
      return true;
    }

    const req = context.switchToHttp().getRequest<RequisicaoAutenticada>();
    const usuario = req.usuario;
    if (!usuario) {
      throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
    }

    const restritoAGestor =
      this.reflector.getAllAndOverride<boolean | undefined>(CHAVE_SOMENTE_GESTOR, [
        handler,
        classe,
      ]) === true;

    if (permissao.tipo === "gestor" && usuario.perfil !== "gestor") {
      throw new DominioErro("SEM_PERMISSAO", "Acesso restrito ao gestor");
    }
    // Comercial passa aqui e é barrado em Fin/Adm pela checagem de módulo abaixo.
    if (restritoAGestor && usuario.perfil !== "gestor" && usuario.perfil !== "comercial") {
      throw new DominioErro("SEM_PERMISSAO", "Acesso restrito ao gestor");
    }

    if (permissao.tipo === "modulo") {
      const permitido = await this.permissoes.temPermissao(
        usuario.perfil,
        permissao.modulo,
        permissao.acao,
      );
      if (!permitido) {
        throw new DominioErro("SEM_PERMISSAO", "Perfil sem permissão para esta ação");
      }
    }

    return true;
  }
}
