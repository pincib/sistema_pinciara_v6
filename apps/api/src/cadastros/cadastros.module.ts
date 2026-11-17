import { Module } from "@nestjs/common";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { EdificiosController } from "./edificios/edificios.controller.js";
import { EdificiosRepository } from "./edificios/edificios.repository.js";
import { EdificiosService } from "./edificios/edificios.service.js";
import { ImoveisController } from "./imoveis/imoveis.controller.js";
import { ImoveisRepository } from "./imoveis/imoveis.repository.js";
import { ImoveisService } from "./imoveis/imoveis.service.js";
import { EdificioImovelLixeiraBuscaProvider } from "./imoveis/imovel-edificio-lixeira-busca.provider.js";
import { PessoaLixeiraBuscaProvider } from "./pessoas/pessoa-lixeira-busca.provider.js";
import { PessoasController } from "./pessoas/pessoas.controller.js";
import { PessoasRepository } from "./pessoas/pessoas.repository.js";
import { PessoasService } from "./pessoas/pessoas.service.js";

@Module({
  imports: [NucleoModule],
  controllers: [PessoasController, EdificiosController, ImoveisController],
  providers: [
    PessoasRepository,
    PessoasService,
    PessoaLixeiraBuscaProvider,
    EdificiosRepository,
    EdificiosService,
    ImoveisRepository,
    ImoveisService,
    EdificioImovelLixeiraBuscaProvider,
  ],
  exports: [
    PessoasRepository,
    PessoasService,
    EdificiosRepository,
    EdificiosService,
    ImoveisRepository,
    ImoveisService,
  ],
})
export class CadastrosModule {}
