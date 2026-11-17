import { Body, Controller, Get, Header, Inject, Post, Query, Req } from "@nestjs/common";
import {
  type CriarIndiceEconomicoInput,
  CriarIndiceEconomicoSchema,
  type FiltroIndicesEconomicosInput,
  FiltroIndicesEconomicosSchema,
} from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import type { IndiceEconomicoDto } from "./indices-reajustes.repository.js";
import { IndicesReajustesService } from "./indices-reajustes.service.js";

@Modulo("contratos")
@Controller("indices-economicos")
export class IndicesEconomicosController {
  constructor(
    @Inject(IndicesReajustesService) private readonly reajustes: IndicesReajustesService,
  ) {}

  @Get()
  @Permite("contratos", "ler")
  @Header("Cache-Control", "no-store")
  async listar(
    @Query(new ZodValidationPipe(FiltroIndicesEconomicosSchema))
    filtro: FiltroIndicesEconomicosInput,
  ) {
    return this.reajustes.listarIndices(filtro);
  }

  @Post()
  @Permite("contratos", "gerenciar")
  @Header("Cache-Control", "no-store")
  async criar(
    @Body(new ZodValidationPipe(CriarIndiceEconomicoSchema)) corpo: CriarIndiceEconomicoInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<IndiceEconomicoDto> {
    return this.reajustes.criarIndice(corpo, {
      usuarioId: req.usuario?.id ?? null,
      ip: req.ip ?? null,
    });
  }
}
