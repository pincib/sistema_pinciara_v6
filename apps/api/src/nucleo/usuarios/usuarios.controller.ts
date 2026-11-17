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
} from "@nestjs/common";
import {
  type AtualizarUsuarioInput,
  AtualizarUsuarioSchema,
  type CriarUsuarioInput,
  CriarUsuarioSchema,
} from "@pinciara/shared";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { Modulo, Permite, RestritoAGestor } from "../modulos.registry.js";
import type { UsuarioPublico } from "./usuarios.repository.js";
import { UsuariosService } from "./usuarios.service.js";

@Modulo("nucleo")
@RestritoAGestor()
@Controller("usuarios")
export class UsuariosController {
  constructor(@Inject(UsuariosService) private readonly usuarios: UsuariosService) {}

  @Get()
  @Permite("nucleo", "ler")
  async listar(): Promise<{ dados: UsuarioPublico[]; total: number }> {
    const dados = await this.usuarios.listar();
    return { dados, total: dados.length };
  }

  @Post()
  @Permite("nucleo", "gerenciar")
  async criar(
    @Body(new ZodValidationPipe(CriarUsuarioSchema)) corpo: CriarUsuarioInput,
  ): Promise<{ usuario: UsuarioPublico; senhaTemporaria: string }> {
    return this.usuarios.criar(corpo);
  }

  @Patch(":id")
  @Permite("nucleo", "gerenciar")
  async atualizar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarUsuarioSchema)) corpo: AtualizarUsuarioInput,
  ): Promise<UsuarioPublico> {
    return this.usuarios.atualizar(id, corpo);
  }

  @Post(":id/ativar")
  @HttpCode(200)
  @Permite("nucleo", "gerenciar")
  async ativar(@Param("id", ParseIntPipe) id: number): Promise<UsuarioPublico> {
    return this.usuarios.ativar(id);
  }

  @Post(":id/desativar")
  @HttpCode(200)
  @Permite("nucleo", "gerenciar")
  async desativar(@Param("id", ParseIntPipe) id: number): Promise<UsuarioPublico> {
    return this.usuarios.desativar(id);
  }

  @Post(":id/senha-temporaria")
  @HttpCode(200)
  @Permite("nucleo", "gerenciar")
  async gerarSenhaTemporaria(
    @Param("id", ParseIntPipe) id: number,
  ): Promise<{ senhaTemporaria: string }> {
    return this.usuarios.gerarNovaSenhaTemporaria(id);
  }
}
