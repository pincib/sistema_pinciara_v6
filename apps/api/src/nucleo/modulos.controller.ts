import { Controller, Get, HttpCode, Inject, Optional, Param, Post, Req } from "@nestjs/common";
import type { Kysely } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";
import { AuditoriaService } from "./auditoria/auditoria.service.js";
import type { RequisicaoAutenticada } from "./auth/sessao.guard.js";
import { type EstadoModulo, Modulo, ModulosRegistryService, Permite } from "./modulos.registry.js";

@Modulo("nucleo")
@Controller("modulos")
export class ModulosController {
  constructor(
    @Inject(ModulosRegistryService) private readonly modulos: ModulosRegistryService,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
    @Optional() @Inject(BANCO_KYSELY) private readonly db?: Kysely<BancoDados> | null,
  ) {}

  @Get()
  @Permite("nucleo", "ler")
  async listar(): Promise<{ dados: EstadoModulo[]; total: number }> {
    const dados = await this.modulos.listar();
    return { dados, total: dados.length };
  }

  @Post(":nome/ativar")
  @HttpCode(200)
  @Permite("nucleo", "gerenciar")
  async ativar(
    @Param("nome") nome: string,
    @Req() req: RequisicaoAutenticada,
  ): Promise<{ nome: string; ativo: boolean }> {
    await this.modulos.ativar(nome);
    if (this.db) {
      await this.auditoria.registrar(this.db, {
        usuarioId: req.usuario?.id ?? null,
        ip: req.ip ?? null,
        acao: "alterar",
        entidade: "modulo",
        entidadeId: nome,
        antes: { ativo: false },
        depois: { ativo: true },
      });
    }
    return { nome, ativo: true };
  }

  @Post(":nome/desativar")
  @HttpCode(200)
  @Permite("nucleo", "gerenciar")
  async desativar(
    @Param("nome") nome: string,
    @Req() req: RequisicaoAutenticada,
  ): Promise<{ nome: string; ativo: boolean }> {
    await this.modulos.desativar(nome);
    if (this.db) {
      await this.auditoria.registrar(this.db, {
        usuarioId: req.usuario?.id ?? null,
        ip: req.ip ?? null,
        acao: "alterar",
        entidade: "modulo",
        entidadeId: nome,
        antes: { ativo: true },
        depois: { ativo: false },
      });
    }
    return { nome, ativo: false };
  }
}
