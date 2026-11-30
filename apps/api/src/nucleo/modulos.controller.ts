import { Controller, Get, HttpCode, Inject, Param, Post, Req } from "@nestjs/common";
import type { RequisicaoAutenticada } from "./auth/sessao.guard.js";
import {
  type EstadoModulo,
  Modulo,
  ModulosRegistryService,
  Permite,
  RestritoAGestor,
} from "./modulos.registry.js";

@Modulo("nucleo")
@Controller("modulos")
export class ModulosController {
  constructor(@Inject(ModulosRegistryService) private readonly modulos: ModulosRegistryService) {}

  @Get()
  @Permite("nucleo", "ler")
  async listar(): Promise<{ dados: EstadoModulo[]; total: number }> {
    const dados = await this.modulos.listar();
    return { dados, total: dados.length };
  }

  @Post(":nome/ativar")
  @HttpCode(200)
  @RestritoAGestor()
  @Permite("nucleo", "gerenciar")
  async ativar(
    @Param("nome") nome: string,
    @Req() req: RequisicaoAutenticada,
  ): Promise<{ nome: string; ativo: boolean }> {
    await this.modulos.ativar(nome, {
      usuarioId: req.usuario?.id ?? null,
      ip: req.ip ?? null,
    });
    return { nome, ativo: true };
  }

  @Post(":nome/desativar")
  @HttpCode(200)
  @RestritoAGestor()
  @Permite("nucleo", "gerenciar")
  async desativar(
    @Param("nome") nome: string,
    @Req() req: RequisicaoAutenticada,
  ): Promise<{ nome: string; ativo: boolean }> {
    await this.modulos.desativar(nome, {
      usuarioId: req.usuario?.id ?? null,
      ip: req.ip ?? null,
    });
    return { nome, ativo: false };
  }
}
