import { randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { DominioErro } from "@pinciara/shared";
import { registrarLog } from "../../shared-kernel/logger.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import {
  hashSenha,
  verificarSenha,
  verificarSenhaComTempoConstante,
} from "../../shared-kernel/senha.js";
import { ModulosRegistryService } from "../modulos.registry.js";
import { type UsuarioPublico, UsuariosRepository } from "../usuarios/usuarios.repository.js";
import {
  hashTokenSessao,
  type SessaoAutenticada,
  SessoesRepository,
} from "./sessoes.repository.js";

export const HORAS_EXPIRACAO_SESSAO = 12;
export const INTERVALO_ATUALIZAR_USO_MS = 5 * 60 * 1000;
export const NOME_COOKIE_SESSAO = "pinciara_sid";

@Injectable()
export class AuthService {
  constructor(
    @Inject(UsuariosRepository) private readonly usuariosRepo: UsuariosRepository,
    @Inject(SessoesRepository) private readonly sessoesRepo: SessoesRepository,
    @Inject(ModulosRegistryService) private readonly modulosRegistry: ModulosRegistryService,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
  ) {}

  private async listarNomesModulosAtivos(): Promise<string[]> {
    const lista = await this.modulosRegistry.listar();
    return lista.filter((m) => m.ativo).map((m) => m.nome);
  }

  async login(entrada: {
    email: string;
    senha: string;
    ip: string | null;
    userAgent: string | null;
  }): Promise<{
    token: string;
    csrf: string;
    usuario: UsuarioPublico;
    modulos: string[];
  }> {
    const emailLower = entrada.email.trim().toLowerCase();
    const usuario = await this.usuariosRepo.buscarParaLoginPorEmail(emailLower);
    const senhaValida = await verificarSenhaComTempoConstante(
      usuario?.senha_hash ?? null,
      entrada.senha,
    );

    if (!usuario?.ativo || !senhaValida) {
      registrarLog({
        nivel: "warn",
        mensagem: "falha_login",
        ...(usuario ? { usuario_id: usuario.id } : {}),
        detalhe: { ip: entrada.ip },
      });
      throw new DominioErro("NAO_AUTENTICADO", "E-mail ou senha inválidos");
    }

    const token = randomBytes(32).toString("base64url");
    const csrf = randomBytes(24).toString("base64url");
    const idHash = hashTokenSessao(token);
    const agora = this.relogio.agora();
    const expiraEm = new Date(agora.getTime() + HORAS_EXPIRACAO_SESSAO * 3600 * 1000);

    await this.sessoesRepo.criar({
      idHash,
      usuarioId: usuario.id,
      csrf,
      criadaEm: agora,
      expiraEm,
      ip: entrada.ip,
      userAgent: entrada.userAgent,
    });

    const { senha_hash: _omitido, ...usuarioPublico } = usuario;
    const modulos = await this.listarNomesModulosAtivos();

    return {
      token,
      csrf,
      usuario: usuarioPublico,
      modulos,
    };
  }

  async autenticarPorToken(token: string): Promise<SessaoAutenticada | null> {
    if (!token) {
      return null;
    }
    const idHash = hashTokenSessao(token);
    const agora = this.relogio.agora();
    const sessao = await this.sessoesRepo.buscarAtivaPorHash(idHash, agora);
    if (!sessao) {
      return null;
    }
    if (agora.getTime() - sessao.ultimoUsoEm.getTime() >= INTERVALO_ATUALIZAR_USO_MS) {
      await this.sessoesRepo.atualizarUltimoUso(idHash, agora);
    }
    return sessao;
  }

  async obterDadosSessao(sessao: SessaoAutenticada): Promise<{
    usuario: UsuarioPublico;
    perfil: UsuarioPublico["perfil"];
    modulos: string[];
    csrf: string;
  }> {
    const modulos = await this.listarNomesModulosAtivos();
    return {
      usuario: sessao.usuario,
      perfil: sessao.usuario.perfil,
      modulos,
      csrf: sessao.csrf,
    };
  }

  async logout(idHash: Buffer): Promise<void> {
    await this.sessoesRepo.revogarPorHash(idHash, this.relogio.agora());
  }

  async trocarSenha(entrada: {
    usuarioId: number;
    sessaoHashAtual: Buffer;
    senhaAtual: string;
    senhaNova: string;
  }): Promise<void> {
    const db = this.usuariosRepo.exigirBanco();
    const agora = this.relogio.agora();

    const usuario = await db
      .selectFrom("usuarios")
      .select(["id", "senha_hash", "ativo", "deletado_em"])
      .where("id", "=", entrada.usuarioId)
      .where("deletado_em", "is", null)
      .executeTakeFirst();

    if (!usuario?.ativo) {
      throw new DominioErro("NAO_AUTENTICADO", "Sessão inválida");
    }

    const confere = await verificarSenha(usuario.senha_hash, entrada.senhaAtual);
    if (!confere) {
      throw new DominioErro("REGRA_NEGOCIO", "Senha atual inválida");
    }

    const novoHash = await hashSenha(entrada.senhaNova);

    await db.transaction().execute(async (tx) => {
      await this.usuariosRepo.atualizarSenha(entrada.usuarioId, novoHash, false, tx);
      await this.sessoesRepo.revogarOutrasDoUsuario(
        entrada.usuarioId,
        entrada.sessaoHashAtual,
        agora,
        tx,
      );
    });
  }
}
