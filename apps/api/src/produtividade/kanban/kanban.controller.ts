import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import {
  type AtualizarCardKanbanInput,
  AtualizarCardKanbanSchema,
  type AtualizarChecklistKanbanInput,
  AtualizarChecklistKanbanSchema,
  type AtualizarColunaKanbanInput,
  AtualizarColunaKanbanSchema,
  type AtualizarQuadroKanbanInput,
  AtualizarQuadroKanbanSchema,
  type CriarCardKanbanInput,
  CriarCardKanbanSchema,
  type CriarChecklistKanbanInput,
  CriarChecklistKanbanSchema,
  type CriarColunaKanbanInput,
  CriarColunaKanbanSchema,
  type CriarQuadroKanbanInput,
  CriarQuadroKanbanSchema,
  type ListarCardsPrazosQueryInput,
  ListarCardsPrazosQuerySchema,
  type MoverCardKanbanInput,
  MoverCardKanbanSchema,
} from "@pinciara/shared";
import { atorComercialDe } from "../../comercial/lead.policy.js";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { KanbanService } from "./kanban.service.js";

@Modulo("produtividade")
@Controller("kanban")
export class KanbanController {
  constructor(@Inject(KanbanService) private readonly kanban: KanbanService) {}

  @Get("quadros")
  @Permite("produtividade", "ler")
  @Header("Cache-Control", "no-store")
  async listarQuadros() {
    return this.kanban.listarQuadros();
  }

  @Get("cards/prazos")
  @Permite("produtividade", "ler")
  @Header("Cache-Control", "no-store")
  async listarCardsComPrazo(
    @Query(new ZodValidationPipe(ListarCardsPrazosQuerySchema)) query: ListarCardsPrazosQueryInput,
  ) {
    return this.kanban.listarCardsComPrazo(query.inicio, query.fim);
  }

  @Post("quadros")
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async criarQuadro(
    @Body(new ZodValidationPipe(CriarQuadroKanbanSchema)) corpo: CriarQuadroKanbanInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.kanban.criarQuadro(corpo, atorComercialDe(req));
  }

  @Get("quadros/:id")
  @Permite("produtividade", "ler")
  @Header("Cache-Control", "no-store")
  async buscarQuadro(@Param("id", ParseIntPipe) id: number) {
    return this.kanban.buscarQuadroPorId(id);
  }

  @Patch("quadros/:id")
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async atualizarQuadro(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarQuadroKanbanSchema)) corpo: AtualizarQuadroKanbanInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.kanban.atualizarQuadro(id, corpo, atorComercialDe(req));
  }

  @Delete("quadros/:id")
  @HttpCode(204)
  @Permite("produtividade", "gerenciar")
  @Header("Cache-Control", "no-store")
  async removerQuadro(@Param("id", ParseIntPipe) id: number, @Req() req: RequisicaoAutenticada) {
    await this.kanban.removerQuadro(id, atorComercialDe(req));
  }

  @Post("quadros/:id/colunas")
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async criarColuna(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(CriarColunaKanbanSchema)) corpo: CriarColunaKanbanInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.kanban.criarColuna(id, corpo, atorComercialDe(req));
  }

  @Patch("colunas/:id")
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async atualizarColuna(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarColunaKanbanSchema)) corpo: AtualizarColunaKanbanInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.kanban.atualizarColuna(id, corpo, atorComercialDe(req));
  }

  @Post("quadros/:id/cards")
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async criarCard(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(CriarCardKanbanSchema)) corpo: CriarCardKanbanInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.kanban.criarCard(id, corpo, atorComercialDe(req));
  }

  @Patch("cards/:id")
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async atualizarCard(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarCardKanbanSchema)) corpo: AtualizarCardKanbanInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.kanban.atualizarCard(id, corpo, atorComercialDe(req));
  }

  @Delete("cards/:id")
  @HttpCode(204)
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async removerCard(@Param("id", ParseIntPipe) id: number, @Req() req: RequisicaoAutenticada) {
    await this.kanban.removerCard(id, atorComercialDe(req));
  }

  @Post("cards/:id/mover")
  @HttpCode(200)
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async moverCard(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(MoverCardKanbanSchema)) corpo: MoverCardKanbanInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.kanban.moverCard(id, corpo, atorComercialDe(req));
  }

  @Post("cards/:id/checklist")
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async criarChecklist(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(CriarChecklistKanbanSchema)) corpo: CriarChecklistKanbanInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.kanban.adicionarChecklist(id, corpo, atorComercialDe(req));
  }

  @Patch("checklist/:id")
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async atualizarChecklist(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarChecklistKanbanSchema))
    corpo: AtualizarChecklistKanbanInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.kanban.atualizarChecklist(id, corpo, atorComercialDe(req));
  }
}
