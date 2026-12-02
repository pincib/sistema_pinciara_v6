import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from "@nestjs/common";
import {
  type AbrirCicloBimestralInput,
  AbrirCicloBimestralSchema,
  type AtualizarCicloBimestralInput,
  AtualizarCicloBimestralSchema,
  type AtualizarModeloMensagemInput,
  AtualizarModeloMensagemSchema,
  type DefinirEtiquetaProprietarioInput,
  DefinirEtiquetaProprietarioSchema,
  type MoverCartaoBimestralInput,
  MoverCartaoBimestralSchema,
  type MoverPlacaInput,
  MoverPlacaSchema,
  type QueryWhatsappLeadInput,
  QueryWhatsappLeadSchema,
  type ReativarImovelProprietarioInput,
  ReativarImovelProprietarioSchema,
} from "@pinciara/shared";
import { ModelosMensagemService } from "../comercial/modelos-mensagem.service.js";
import type { RequisicaoAutenticada } from "../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../nucleo/modulos.registry.js";
import { PlacasService } from "../placas/placas.service.js";
import { ZodValidationPipe } from "../shared-kernel/zod-validacao.pipe.js";
import { AtualizacaoBimestralService } from "./atualizacao-bimestral.service.js";

function atorDe(req: RequisicaoAutenticada) {
  return {
    usuarioId: req.usuario?.id ?? null,
    ip: req.ip ?? null,
  };
}

@Modulo("negocios")
@Controller("negocios")
export class NegociosController {
  constructor(
    @Inject(AtualizacaoBimestralService)
    private readonly atualizacao: AtualizacaoBimestralService,
    @Inject(ModelosMensagemService)
    private readonly modelos: ModelosMensagemService,
    @Inject(PlacasService)
    private readonly placas: PlacasService,
  ) {}

  @Get("atualizacao/quadro")
  @Permite("negocios", "ler")
  async obterQuadro() {
    return this.atualizacao.obterQuadro();
  }

  @Get("atualizacao/ciclo")
  @Permite("negocios", "ler")
  async obterCiclo() {
    return this.atualizacao.obterCiclo();
  }

  @Post("atualizacao/ciclos")
  @Permite("negocios", "gerenciar")
  async abrirCiclo(
    @Body(new ZodValidationPipe(AbrirCicloBimestralSchema)) corpo: AbrirCicloBimestralInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.atualizacao.abrirCicloManual(corpo, atorDe(req));
  }

  @Patch("atualizacao/ciclo")
  @Permite("negocios", "gerenciar")
  async atualizarDuracaoCiclo(
    @Body(new ZodValidationPipe(AtualizarCicloBimestralSchema)) corpo: AtualizarCicloBimestralInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.atualizacao.atualizarDuracaoCiclo(corpo, atorDe(req));
  }

  @Post("atualizacao/cartoes/:id/mover")
  @Permite("negocios", "escrever")
  async moverCartao(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(MoverCartaoBimestralSchema)) corpo: MoverCartaoBimestralInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.atualizacao.moverCartao(id, corpo, atorDe(req));
  }

  @Put("atualizacao/proprietarios/:id/etiqueta")
  @Permite("negocios", "escrever")
  async definirEtiqueta(
    @Param("id", ParseIntPipe) proprietarioPessoaId: number,
    @Body(new ZodValidationPipe(DefinirEtiquetaProprietarioSchema))
    corpo: DefinirEtiquetaProprietarioInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.atualizacao.definirEtiquetaProprietario(proprietarioPessoaId, corpo, atorDe(req));
  }

  @Post("atualizacao/proprietarios/:id/reativar-imoveis")
  @Permite("negocios", "escrever")
  async reativarImovel(
    @Param("id", ParseIntPipe) proprietarioPessoaId: number,
    @Body(new ZodValidationPipe(ReativarImovelProprietarioSchema))
    corpo: ReativarImovelProprietarioInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.atualizacao.reativarImovelProprietario(
      proprietarioPessoaId,
      corpo.imovel_id,
      atorDe(req),
    );
  }

  @Get("atualizacao/proprietarios/:id/whatsapp")
  @Permite("negocios", "ler")
  @Header("Cache-Control", "no-store")
  async gerarWhatsappProprietario(
    @Param("id", ParseIntPipe) proprietarioPessoaId: number,
    @Query(new ZodValidationPipe(QueryWhatsappLeadSchema)) query: QueryWhatsappLeadInput,
  ) {
    return this.atualizacao.gerarWhatsappProprietario(proprietarioPessoaId, query);
  }

  @Post("atualizacao/proprietarios/:id/whatsapp/registro")
  @Permite("negocios", "escrever")
  @Header("Cache-Control", "no-store")
  async registrarWhatsappProprietario(
    @Param("id", ParseIntPipe) proprietarioPessoaId: number,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.atualizacao.registrarContatoWhatsapp(proprietarioPessoaId, atorDe(req));
  }

  @Get("modelos/atualizacao-bimestral")
  @Permite("negocios", "ler")
  @Header("Cache-Control", "no-store")
  async obterModeloAtualizacaoBimestral() {
    return this.modelos.obterModelo("atualizacao_bimestral");
  }

  @Put("modelos/atualizacao-bimestral")
  @Permite("negocios", "gerenciar")
  @Header("Cache-Control", "no-store")
  async atualizarModeloAtualizacaoBimestral(
    @Body(new ZodValidationPipe(AtualizarModeloMensagemSchema))
    corpo: AtualizarModeloMensagemInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.modelos.atualizarModelo("atualizacao_bimestral", corpo, atorDe(req));
  }

  @Get("placas/quadro")
  @Permite("placas", "ler")
  @Header("Cache-Control", "no-store")
  async obterQuadroPlacas() {
    return this.placas.obterQuadro();
  }

  @Post("placas/:id/mover")
  @HttpCode(200)
  @Permite("placas", "escrever")
  async moverPlacaQuadro(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(MoverPlacaSchema)) corpo: MoverPlacaInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.placas.mover(id, corpo, atorDe(req));
  }
}
