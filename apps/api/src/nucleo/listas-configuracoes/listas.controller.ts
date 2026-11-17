import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import {
  type AtualizarItemListaInput,
  AtualizarItemListaSchema,
  type CriarItemListaInput,
  CriarItemListaSchema,
  type FiltroListaSistemaInput,
  FiltroListaSistemaSchema,
  type NomeListaSistema,
  NomeListaSistemaSchema,
} from "@pinciara/shared";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import type { RequisicaoAutenticada } from "../auth/sessao.guard.js";
import { Modulo, Permite } from "../modulos.registry.js";
import type { ItemListaSistemaDto } from "./listas.repository.js";
import { ListasService } from "./listas.service.js";

@Modulo("nucleo")
@Controller("listas")
export class ListasController {
  constructor(@Inject(ListasService) private readonly listas: ListasService) {}

  @Get(":lista")
  @Permite("nucleo", "ler")
  async listar(
    @Param("lista", new ZodValidationPipe(NomeListaSistemaSchema)) lista: NomeListaSistema,
    @Query(new ZodValidationPipe(FiltroListaSistemaSchema)) filtro: FiltroListaSistemaInput,
  ): Promise<{ dados: ItemListaSistemaDto[]; total: number }> {
    const dados = await this.listas.listar(lista, filtro.apenasAtivos === true);
    return { dados, total: dados.length };
  }

  @Post(":lista")
  @Permite("nucleo", "gerenciar")
  async criar(
    @Param("lista", new ZodValidationPipe(NomeListaSistemaSchema)) lista: NomeListaSistema,
    @Body(new ZodValidationPipe(CriarItemListaSchema)) corpo: CriarItemListaInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<ItemListaSistemaDto> {
    return this.listas.criar(lista, corpo, {
      usuarioId: req.usuario?.id ?? null,
      ip: req.ip ?? null,
    });
  }

  @Patch(":lista/:id")
  @Permite("nucleo", "gerenciar")
  async atualizar(
    @Param("lista", new ZodValidationPipe(NomeListaSistemaSchema)) lista: NomeListaSistema,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarItemListaSchema)) corpo: AtualizarItemListaInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<ItemListaSistemaDto> {
    return this.listas.atualizar(lista, id, corpo, {
      usuarioId: req.usuario?.id ?? null,
      ip: req.ip ?? null,
    });
  }
}
