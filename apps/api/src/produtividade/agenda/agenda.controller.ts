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
  Res,
} from "@nestjs/common";
import {
  type AtualizarAgendaEventoInput,
  AtualizarAgendaEventoSchema,
  type CriarAgendaEventoInput,
  CriarAgendaEventoSchema,
  DominioErro,
  type EscopoAgendaQueryInput,
  EscopoAgendaQuerySchema,
  type ListarAgendaEventosQueryInput,
  ListarAgendaEventosQuerySchema,
} from "@pinciara/shared";
import type { Response } from "express";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite, RotaPublica, SomenteSessao } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { AgendaService } from "./agenda.service.js";

function usuarioObrigatorio(req: RequisicaoAutenticada) {
  if (!req.usuario) {
    throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
  }
  return { id: req.usuario.id, perfil: req.usuario.perfil, ip: req.ip ?? null };
}

@Modulo("produtividade")
@Controller("agenda")
export class AgendaController {
  constructor(@Inject(AgendaService) private readonly agenda: AgendaService) {}

  @Get("eventos")
  @Permite("produtividade", "ler")
  @Header("Cache-Control", "no-store")
  async listar(
    @Query(new ZodValidationPipe(ListarAgendaEventosQuerySchema))
    query: ListarAgendaEventosQueryInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.agenda.listarEventos(query, usuarioObrigatorio(req));
  }

  @Post("eventos")
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async criar(
    @Body(new ZodValidationPipe(CriarAgendaEventoSchema)) corpo: CriarAgendaEventoInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.agenda.criar(corpo, usuarioObrigatorio(req));
  }

  @Patch("eventos/:id")
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async atualizar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarAgendaEventoSchema)) corpo: AtualizarAgendaEventoInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.agenda.atualizar(id, corpo, usuarioObrigatorio(req));
  }

  @Delete("eventos/:id")
  @HttpCode(204)
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async remover(
    @Param("id", ParseIntPipe) id: number,
    @Query(new ZodValidationPipe(EscopoAgendaQuerySchema)) query: EscopoAgendaQueryInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    await this.agenda.remover(id, query.escopo, usuarioObrigatorio(req));
  }

  @Get("ics")
  @Permite("produtividade", "ler")
  async exportarIcs(
    @Query(new ZodValidationPipe(ListarAgendaEventosQuerySchema))
    query: ListarAgendaEventosQueryInput,
    @Req() req: RequisicaoAutenticada,
    @Res() res: Response,
  ): Promise<void> {
    const ics = await this.agenda.exportarIcsUsuario(query, usuarioObrigatorio(req));
    res.setHeader("Content-Type", "text/calendar; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="agenda.ics"');
    res.setHeader("Cache-Control", "no-store");
    res.status(200).send(ics);
  }

  @Get("feed/:token")
  @RotaPublica()
  async feedPublico(@Param("token") token: string, @Res() res: Response): Promise<void> {
    const ics = await this.agenda.gerarFeedPorToken(token);
    res.setHeader("Content-Type", "text/calendar; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.status(200).send(ics);
  }

  @Post("token/revogar")
  @HttpCode(200)
  @SomenteSessao()
  @Header("Cache-Control", "no-store")
  async revogarToken(@Req() req: RequisicaoAutenticada) {
    const u = usuarioObrigatorio(req);
    return this.agenda.revogarEGerarToken(u.id, { usuarioId: u.id, ip: u.ip });
  }
}
