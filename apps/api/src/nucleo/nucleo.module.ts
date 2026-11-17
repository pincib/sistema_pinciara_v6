import { Module } from "@nestjs/common";
import { UsuariosController } from "./usuarios/usuarios.controller.js";
import { UsuariosRepository } from "./usuarios/usuarios.repository.js";
import { UsuariosService } from "./usuarios/usuarios.service.js";

@Module({
  controllers: [UsuariosController],
  providers: [UsuariosRepository, UsuariosService],
  exports: [UsuariosRepository, UsuariosService],
})
export class NucleoModule {}
