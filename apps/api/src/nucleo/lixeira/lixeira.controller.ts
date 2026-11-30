import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import {
  DominioErro,
  type EsvaziarLixeiraInput,
  EsvaziarLixeiraSchema,
  type FiltroLixeiraInput,
  FiltroLixeiraSchema,
  type ItemLixeiraDto,
} from "@pinciara/shared";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import type { RequisicaoAutenticada } from "../auth/sessao.guard.js";
import { Modulo, Permite, RestritoAGestor, SomenteSessao } from "../modulos.registry.js";
import { LixeiraService } from "./lixeira.registry.js";

@Modulo("nucleo")
@Controller("lixeira")
export class LixeiraController {
  constructor(@Inject(LixeiraService) private readonly lixeira: LixeiraService) {}

  @Get()
  @SomenteSessao()
  @Header("Cache-Control", "no-store")
  async listar(
    @Query(new ZodValidationPipe(FiltroLixeiraSchema)) filtro: FiltroLixeiraInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<{ dados: ItemLixeiraDto[]; total: number }> {
    if (!req.usuario) {
      throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
    }
    const dados = await this.lixeira.listar(
      { id: req.usuario.id, perfil: req.usuario.perfil },
      filtro.entidade,
    );
    return { dados, total: dados.length };
  }

  @Post("esvaziar")
  @HttpCode(200)
  @RestritoAGestor()
  @Permite("nucleo", "gerenciar")
  async esvaziar(
    @Body(new ZodValidationPipe(EsvaziarLixeiraSchema)) corpo: EsvaziarLixeiraInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    if (!req.usuario) {
      throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
    }
    return this.lixeira.esvaziar(corpo.confirmarContagem, {
      usuarioId: req.usuario.id,
      perfil: req.usuario.perfil,
      ip: req.ip ?? null,
    });
  }

  @Post(":entidade/:id/restaurar")
  @HttpCode(200)
  @SomenteSessao()
  async restaurar(
    @Param("entidade") entidade: string,
    @Param("id") id: string,
    @Req() req: RequisicaoAutenticada,
  ): Promise<ItemLixeiraDto> {
    if (!req.usuario) {
      throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
    }
    return this.lixeira.restaurar(entidade, id, {
      usuarioId: req.usuario.id,
      perfil: req.usuario.perfil,
      ip: req.ip ?? null,
    });
  }

  @Delete(":entidade/:id")
  @HttpCode(204)
  @SomenteSessao()
  async apagarDefinitivo(
    @Param("entidade") entidade: string,
    @Param("id") id: string,
    @Req() req: RequisicaoAutenticada,
  ): Promise<void> {
    if (!req.usuario) {
      throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
    }
    await this.lixeira.apagarDefinitivo(entidade, id, {
      usuarioId: req.usuario.id,
      perfil: req.usuario.perfil,
      ip: req.ip ?? null,
    });
  }
}
