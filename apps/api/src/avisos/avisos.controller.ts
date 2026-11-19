import {
  Body,
  Controller,
  Get,
  Header,
  Inject,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Req,
} from "@nestjs/common";
import {
  type AtualizarPreferenciasAvisosInput,
  AtualizarPreferenciasAvisosSchema,
  DominioErro,
  type FiltroAvisosInput,
  FiltroAvisosSchema,
} from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../nucleo/auth/sessao.guard.js";
import { Modulo, SomenteSessao } from "../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../shared-kernel/zod-validacao.pipe.js";
import { AvisosService } from "./avisos.service.js";

function usuarioIdObrigatorio(req: RequisicaoAutenticada): number {
  if (!req.usuario?.id) {
    throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
  }
  return req.usuario.id;
}

@Modulo("avisos")
@Controller("avisos")
export class AvisosController {
  constructor(@Inject(AvisosService) private readonly avisos: AvisosService) {}

  @Get()
  @SomenteSessao()
  @Header("Cache-Control", "no-store")
  async listar(
    @Query(new ZodValidationPipe(FiltroAvisosSchema)) filtro: FiltroAvisosInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.avisos.listarDoUsuario(usuarioIdObrigatorio(req), filtro);
  }

  @Get("contador")
  @SomenteSessao()
  @Header("Cache-Control", "no-store")
  async contador(@Req() req: RequisicaoAutenticada) {
    const nao_lidos = await this.avisos.contarNaoLidos(usuarioIdObrigatorio(req));
    return { nao_lidos };
  }

  @Get("preferencias")
  @SomenteSessao()
  @Header("Cache-Control", "no-store")
  async obterPreferencias(@Req() req: RequisicaoAutenticada) {
    return this.avisos.obterPreferencias(usuarioIdObrigatorio(req));
  }

  @Put("preferencias")
  @SomenteSessao()
  async atualizarPreferencias(
    @Body(new ZodValidationPipe(AtualizarPreferenciasAvisosSchema))
    corpo: AtualizarPreferenciasAvisosInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.avisos.atualizarPreferencias(usuarioIdObrigatorio(req), corpo);
  }

  @Post("lidos")
  @SomenteSessao()
  async marcarTodosLidos(@Req() req: RequisicaoAutenticada) {
    return this.avisos.marcarTodosLidos(usuarioIdObrigatorio(req));
  }

  @Post(":id/lido")
  @SomenteSessao()
  async marcarLido(@Param("id", ParseIntPipe) id: number, @Req() req: RequisicaoAutenticada) {
    return this.avisos.marcarLido(id, usuarioIdObrigatorio(req));
  }
}
