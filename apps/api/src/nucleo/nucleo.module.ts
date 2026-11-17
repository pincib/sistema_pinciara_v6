import { Module } from "@nestjs/common";
import { AuditoriaController } from "./auditoria/auditoria.controller.js";
import { AuditoriaService } from "./auditoria/auditoria.service.js";
import { AuthController } from "./auth/auth.controller.js";
import { AuthService } from "./auth/auth.service.js";
import { SessaoGuard } from "./auth/sessao.guard.js";
import { SessoesRepository } from "./auth/sessoes.repository.js";
import { CamposPersonalizadosController } from "./campos-personalizados/campos-personalizados.controller.js";
import { CamposPersonalizadosRepository } from "./campos-personalizados/campos-personalizados.repository.js";
import { CamposPersonalizadosService } from "./campos-personalizados/campos-personalizados.service.js";
import { ConfiguracoesCadastrosController } from "./listas-configuracoes/configuracoes-cadastros.controller.js";
import { ConfiguracoesCadastrosRepository } from "./listas-configuracoes/configuracoes-cadastros.repository.js";
import { ConfiguracoesCadastrosService } from "./listas-configuracoes/configuracoes-cadastros.service.js";
import { ListasController } from "./listas-configuracoes/listas.controller.js";
import { ListasRepository } from "./listas-configuracoes/listas.repository.js";
import { ListasService } from "./listas-configuracoes/listas.service.js";
import { ModulosRegistryService } from "./modulos.registry.js";
import { PerfisController } from "./perfis/perfis.controller.js";
import { PermissoesGuard } from "./perfis/permissoes.guard.js";
import { PermissoesRepository } from "./perfis/permissoes.repository.js";
import { PermissoesService } from "./perfis/permissoes.service.js";
import { UsuariosController } from "./usuarios/usuarios.controller.js";
import { UsuariosRepository } from "./usuarios/usuarios.repository.js";
import { UsuariosService } from "./usuarios/usuarios.service.js";

@Module({
  controllers: [
    AuthController,
    UsuariosController,
    PerfisController,
    AuditoriaController,
    CamposPersonalizadosController,
    ListasController,
    ConfiguracoesCadastrosController,
  ],
  providers: [
    ModulosRegistryService,
    SessoesRepository,
    AuthService,
    SessaoGuard,
    PermissoesRepository,
    PermissoesService,
    PermissoesGuard,
    UsuariosRepository,
    UsuariosService,
    AuditoriaService,
    CamposPersonalizadosRepository,
    CamposPersonalizadosService,
    ListasRepository,
    ListasService,
    ConfiguracoesCadastrosRepository,
    ConfiguracoesCadastrosService,
  ],
  exports: [
    ModulosRegistryService,
    SessoesRepository,
    AuthService,
    SessaoGuard,
    PermissoesRepository,
    PermissoesService,
    PermissoesGuard,
    UsuariosRepository,
    UsuariosService,
    AuditoriaService,
    CamposPersonalizadosRepository,
    CamposPersonalizadosService,
    ListasRepository,
    ListasService,
    ConfiguracoesCadastrosRepository,
    ConfiguracoesCadastrosService,
  ],
})
export class NucleoModule {}
