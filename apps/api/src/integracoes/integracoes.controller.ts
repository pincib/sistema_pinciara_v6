import { Controller, Get, Header, Inject, Param, Post } from "@nestjs/common";
import { Modulo, Permite, RestritoAGestor } from "../nucleo/modulos.registry.js";
import { AdaptadoresDesligados } from "./desligado.adapter.js";

@Modulo("integracoes")
@RestritoAGestor()
@Controller("integracoes")
export class IntegracoesController {
  constructor(
    @Inject(AdaptadoresDesligados)
    private readonly adaptadores: AdaptadoresDesligados,
  ) {}

  @Get()
  @Permite("integracoes", "gerenciar")
  @Header("Cache-Control", "no-store")
  async listar() {
    return { dados: this.adaptadores.listar() };
  }

  @Post(":nome/teste")
  @Permite("integracoes", "gerenciar")
  @Header("Cache-Control", "no-store")
  async testar(@Param("nome") nome: string) {
    return this.adaptadores.testar(nome);
  }
}
