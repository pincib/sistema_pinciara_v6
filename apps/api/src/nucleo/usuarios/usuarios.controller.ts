import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
} from "@nestjs/common";
import {
  type AtualizarUsuarioInput,
  AtualizarUsuarioSchema,
  type CriarUsuarioInput,
  CriarUsuarioSchema,
} from "@pinciara/shared";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import type { RequisicaoAutenticada } from "../auth/sessao.guard.js";
import { Modulo, Permite, RestritoAGestor } from "../modulos.registry.js";
import type { UsuarioPublico } from "./usuarios.repository.js";
import { type AtorUsuario, UsuariosService } from "./usuarios.service.js";

function extrairAtor(req: RequisicaoAutenticada): AtorUsuario {
  return {
    usuarioId: req.usuario?.id ?? null,
    ip: req.ip ?? null,
    ...(req.usuario?.perfil ? { perfil: req.usuario.perfil } : {}),
  };
}

@Modulo("nucleo")
@RestritoAGestor()
@Controller("usuarios")
export class UsuariosController {
  constructor(@Inject(UsuariosService) private readonly usuarios: UsuariosService) {}

  @Get()
  @RestritoAGestor()
  @Permite("nucleo", "ler")
  async listar(): Promise<{ dados: UsuarioPublico[]; total: number }> {
    const dados = await this.usuarios.listar();
    return { dados, total: dados.length };
  }

  @Post()
  @Permite("nucleo", "gerenciar")
  async criar(
    @Body(new ZodValidationPipe(CriarUsuarioSchema)) corpo: CriarUsuarioInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<{ usuario: UsuarioPublico; senhaTemporaria: string }> {
    return this.usuarios.criar(corpo, extrairAtor(req));
  }

  @Patch(":id")
  @Permite("nucleo", "gerenciar")
  async atualizar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarUsuarioSchema)) corpo: AtualizarUsuarioInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<UsuarioPublico> {
    return this.usuarios.atualizar(id, corpo, extrairAtor(req));
  }

  @Post(":id/ativar")
  @HttpCode(200)
  @Permite("nucleo", "gerenciar")
  async ativar(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: RequisicaoAutenticada,
  ): Promise<UsuarioPublico> {
    return this.usuarios.ativar(id, extrairAtor(req));
  }

  @Post(":id/desativar")
  @HttpCode(200)
  @Permite("nucleo", "gerenciar")
  async desativar(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: RequisicaoAutenticada,
  ): Promise<UsuarioPublico> {
    return this.usuarios.desativar(id, extrairAtor(req));
  }

  @Post(":id/senha-temporaria")
  @HttpCode(200)
  @Permite("nucleo", "gerenciar")
  async gerarSenhaTemporaria(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: RequisicaoAutenticada,
  ): Promise<{ senhaTemporaria: string }> {
    return this.usuarios.gerarNovaSenhaTemporaria(id, extrairAtor(req));
  }
}
