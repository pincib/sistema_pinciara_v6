import { Controller, Get, Header, Inject, Query, Req } from "@nestjs/common";
import {
  type BuscaGlobalQueryInput,
  BuscaGlobalQuerySchema,
  DominioErro,
  type ItemBuscaGlobalDto,
} from "@pinciara/shared";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import type { RequisicaoAutenticada } from "../auth/sessao.guard.js";
import { Modulo, SomenteSessao } from "../modulos.registry.js";
import { BuscaService } from "./busca.service.js";

@Modulo("nucleo")
@Controller("busca")
export class BuscaController {
  constructor(@Inject(BuscaService) private readonly busca: BuscaService) {}

  @Get()
  @SomenteSessao()
  @Header("Cache-Control", "no-store")
  async pesquisar(
    @Query(new ZodValidationPipe(BuscaGlobalQuerySchema)) query: BuscaGlobalQueryInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<{ dados: ItemBuscaGlobalDto[]; total: number }> {
    if (!req.usuario) {
      throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
    }
    const dados = await this.busca.buscar(query.q, query.limite, {
      usuarioId: req.usuario.id,
      perfil: req.usuario.perfil,
    });
    return { dados, total: dados.length };
  }
}
