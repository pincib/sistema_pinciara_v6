import { Controller, Get, Header, Inject, Param, Put, Req } from "@nestjs/common";
import { DominioErro } from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../nucleo/auth/sessao.guard.js";
import { Modulo, SomenteSessao } from "../nucleo/modulos.registry.js";
import { AjudaService } from "./ajuda.service.js";

function usuarioIdObrigatorio(req: RequisicaoAutenticada): number {
  if (!req.usuario?.id) {
    throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
  }
  return req.usuario.id;
}

@Modulo("ajuda")
@Controller("ajuda")
export class AjudaController {
  constructor(@Inject(AjudaService) private readonly ajuda: AjudaService) {}

  @Get("guia")
  @SomenteSessao()
  @Header("Cache-Control", "no-store")
  async obterGuia(@Req() req: RequisicaoAutenticada) {
    return this.ajuda.obterGuia(usuarioIdObrigatorio(req));
  }

  @Put("marcas/:bloco")
  @SomenteSessao()
  async marcarVisto(@Param("bloco") bloco: string, @Req() req: RequisicaoAutenticada) {
    return this.ajuda.marcarBlocoVisto(usuarioIdObrigatorio(req), bloco);
  }
}
