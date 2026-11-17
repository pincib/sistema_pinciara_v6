import { Module } from "@nestjs/common";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { EdificiosController } from "./edificios/edificios.controller.js";
import { EdificiosRepository } from "./edificios/edificios.repository.js";
import { EdificiosService } from "./edificios/edificios.service.js";
import { CadastrosExportacaoProvider } from "./exportacao/cadastros-exportacao.provider.js";
import { ImoveisController } from "./imoveis/imoveis.controller.js";
import { ImoveisRepository } from "./imoveis/imoveis.repository.js";
import { ImoveisService } from "./imoveis/imoveis.service.js";
import { EdificioImovelLixeiraBuscaProvider } from "./imoveis/imovel-edificio-lixeira-busca.provider.js";
import { ImportacoesController } from "./importacoes/importacoes.controller.js";
import { ImportacoesRepository } from "./importacoes/importacoes.repository.js";
import { ImportacoesService } from "./importacoes/importacoes.service.js";
import { CadastrosConsultaController } from "./pendentes-codigos/cadastros-consulta.controller.js";
import { CadastrosConsultaService } from "./pendentes-codigos/cadastros-consulta.service.js";
import { PessoaLixeiraBuscaProvider } from "./pessoas/pessoa-lixeira-busca.provider.js";
import { PessoasController } from "./pessoas/pessoas.controller.js";
import { PessoasRepository } from "./pessoas/pessoas.repository.js";
import { PessoasService } from "./pessoas/pessoas.service.js";

@Module({
  imports: [NucleoModule],
  controllers: [
    PessoasController,
    EdificiosController,
    ImoveisController,
    ImportacoesController,
    CadastrosConsultaController,
  ],
  providers: [
    PessoasRepository,
    PessoasService,
    PessoaLixeiraBuscaProvider,
    EdificiosRepository,
    EdificiosService,
    ImoveisRepository,
    ImoveisService,
    EdificioImovelLixeiraBuscaProvider,
    ImportacoesRepository,
    ImportacoesService,
    CadastrosConsultaService,
    CadastrosExportacaoProvider,
  ],
  exports: [
    PessoasRepository,
    PessoasService,
    EdificiosRepository,
    EdificiosService,
    ImoveisRepository,
    ImoveisService,
    ImportacoesRepository,
    ImportacoesService,
    CadastrosConsultaService,
    CadastrosExportacaoProvider,
  ],
})
export class CadastrosModule {}
