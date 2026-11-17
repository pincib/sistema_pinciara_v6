import { Module } from "@nestjs/common";
import { AuthController } from "./auth/auth.controller.js";
import { AuthService } from "./auth/auth.service.js";
import { SessaoGuard } from "./auth/sessao.guard.js";
import { SessoesRepository } from "./auth/sessoes.repository.js";
import { ModulosRegistryService } from "./modulos.registry.js";
import { UsuariosController } from "./usuarios/usuarios.controller.js";
import { UsuariosRepository } from "./usuarios/usuarios.repository.js";
import { UsuariosService } from "./usuarios/usuarios.service.js";

@Module({
  controllers: [AuthController, UsuariosController],
  providers: [
    ModulosRegistryService,
    SessoesRepository,
    AuthService,
    SessaoGuard,
    UsuariosRepository,
    UsuariosService,
  ],
  exports: [
    ModulosRegistryService,
    SessoesRepository,
    AuthService,
    SessaoGuard,
    UsuariosRepository,
    UsuariosService,
  ],
})
export class NucleoModule {}
