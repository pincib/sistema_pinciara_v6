import { Module } from "@nestjs/common";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { PessoaLixeiraBuscaProvider } from "./pessoas/pessoa-lixeira-busca.provider.js";
import { PessoasController } from "./pessoas/pessoas.controller.js";
import { PessoasRepository } from "./pessoas/pessoas.repository.js";
import { PessoasService } from "./pessoas/pessoas.service.js";

@Module({
  imports: [NucleoModule],
  controllers: [PessoasController],
  providers: [PessoasRepository, PessoasService, PessoaLixeiraBuscaProvider],
  exports: [PessoasRepository, PessoasService],
})
export class CadastrosModule {}
