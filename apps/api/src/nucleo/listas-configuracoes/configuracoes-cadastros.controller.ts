import { Body, Controller, Get, Inject, Put, Query, Req } from "@nestjs/common";
import {
  type AtualizarConfiguracaoCadastrosInput,
  AtualizarConfiguracaoCadastrosSchema,
  type FiltroConfiguracaoCadastrosInput,
  FiltroConfiguracaoCadastrosSchema,
} from "@pinciara/shared";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import type { RequisicaoAutenticada } from "../auth/sessao.guard.js";
import { Modulo, Permite } from "../modulos.registry.js";
import type { ConfiguracaoCadastroDto } from "./configuracoes-cadastros.repository.js";
import { ConfiguracoesCadastrosService } from "./configuracoes-cadastros.service.js";

@Modulo("nucleo")
@Controller("configuracoes/cadastros")
export class ConfiguracoesCadastrosController {
  constructor(
    @Inject(ConfiguracoesCadastrosService)
    private readonly configs: ConfiguracoesCadastrosService,
  ) {}

  @Get()
  @Permite("nucleo", "ler")
  async listar(
    @Query(new ZodValidationPipe(FiltroConfiguracaoCadastrosSchema))
    filtro: FiltroConfiguracaoCadastrosInput,
  ): Promise<{ dados: ConfiguracaoCadastroDto[]; total: number }> {
    const dados = await this.configs.listar(filtro.tipo);
    return { dados, total: dados.length };
  }

  @Put()
  @Permite("nucleo", "gerenciar")
  async atualizar(
    @Body(new ZodValidationPipe(AtualizarConfiguracaoCadastrosSchema))
    corpo: AtualizarConfiguracaoCadastrosInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<{ dados: ConfiguracaoCadastroDto[]; total: number }> {
    const dados = await this.configs.atualizar(corpo.itens, {
      usuarioId: req.usuario?.id ?? null,
      ip: req.ip ?? null,
    });
    return { dados, total: dados.length };
  }
}
