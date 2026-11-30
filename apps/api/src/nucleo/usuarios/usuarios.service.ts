import { Inject, Injectable } from "@nestjs/common";
import {
  type AtualizarUsuarioInput,
  type CriarUsuarioInput,
  DominioErro,
  type PerfilUsuario,
} from "@pinciara/shared";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import { gerarSenhaTemporaria, hashSenha } from "../../shared-kernel/senha.js";
import { type AtorAuditoria, AuditoriaService } from "../auditoria/auditoria.service.js";
import { invalidarCacheSessaoPorUsuario } from "../auth/sessao-cache.js";
import { SessoesRepository } from "../auth/sessoes.repository.js";
import { type UsuarioPublico, UsuariosRepository } from "./usuarios.repository.js";

export type AtorUsuario = AtorAuditoria & { perfil?: PerfilUsuario };

@Injectable()
export class UsuariosService {
  constructor(
    @Inject(UsuariosRepository) private readonly repo: UsuariosRepository,
    @Inject(SessoesRepository) private readonly sessoesRepo: SessoesRepository,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
  ) {}

  private exigirAtorGestorSeInformado(ator: AtorUsuario): void {
    if (ator.perfil !== undefined && ator.perfil !== "gestor") {
      throw new DominioErro("SEM_PERMISSAO", "Apenas gestores podem gerenciar usuários");
    }
  }

  async listar(): Promise<UsuarioPublico[]> {
    return this.repo.listar();
  }

  async criar(
    dados: CriarUsuarioInput,
    ator: AtorUsuario = {},
  ): Promise<{ usuario: UsuarioPublico; senhaTemporaria: string }> {
    this.exigirAtorGestorSeInformado(ator);
    const db = this.repo.exigirBanco();
    const emailLower = dados.email.trim().toLowerCase();
    const senhaTemporaria = gerarSenhaTemporaria();
    const senhaHash = await hashSenha(senhaTemporaria);

    const usuario = await db.transaction().execute(async (tx) => {
      const existente = await this.repo.buscarPorEmail(emailLower, tx);
      if (existente) {
        throw new DominioErro("REGRA_NEGOCIO", "E-mail já cadastrado");
      }

      const inserido = await this.repo.inserir(
        {
          nome: dados.nome.trim(),
          email: emailLower,
          telefone: dados.telefone?.trim() || null,
          perfil: dados.perfil,
          senha_hash: senhaHash,
          trocar_senha: true,
        },
        tx,
      );

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "usuario",
        entidadeId: inserido.id,
        antes: null,
        depois: inserido,
      });

      return inserido;
    });

    return { usuario, senhaTemporaria };
  }

  async atualizar(
    id: number,
    dados: AtualizarUsuarioInput,
    ator: AtorUsuario = {},
  ): Promise<UsuarioPublico> {
    this.exigirAtorGestorSeInformado(ator);
    const db = this.repo.exigirBanco();
    let perfilAlterado = false;
    const resultado = await db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Usuário não encontrado");
      }

      perfilAlterado = dados.perfil !== undefined && dados.perfil !== atual.perfil;

      if (
        atual.perfil === "gestor" &&
        atual.ativo &&
        dados.perfil !== undefined &&
        dados.perfil !== "gestor"
      ) {
        const gestores = await this.repo.contarGestoresAtivos(tx);
        if (gestores <= 1) {
          throw new DominioErro(
            "REGRA_NEGOCIO",
            "Não é possível alterar o perfil do último gestor ativo",
          );
        }
      }

      const alterado = await this.repo.atualizar(
        id,
        {
          ...(dados.nome !== undefined ? { nome: dados.nome.trim() } : {}),
          ...(dados.telefone !== undefined ? { telefone: dados.telefone?.trim() || null } : {}),
          ...(dados.perfil !== undefined ? { perfil: dados.perfil } : {}),
        },
        tx,
      );

      if (!alterado) {
        throw new DominioErro("NAO_ENCONTRADO", "Usuário não encontrado");
      }

      if (perfilAlterado) {
        await this.sessoesRepo.revogarTodasDoUsuario(id, this.relogio.agora(), tx);
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "usuario",
        entidadeId: id,
        antes: atual,
        depois: alterado,
      });

      return alterado;
    });

    if (perfilAlterado) {
      invalidarCacheSessaoPorUsuario(id);
    }
    return resultado;
  }

  async ativar(id: number, ator: AtorUsuario = {}): Promise<UsuarioPublico> {
    this.exigirAtorGestorSeInformado(ator);
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Usuário não encontrado");
      }
      const atualizado = await this.repo.definirAtivo(id, true, tx);
      if (!atualizado) {
        throw new DominioErro("NAO_ENCONTRADO", "Usuário não encontrado");
      }
      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "usuario",
        entidadeId: id,
        antes: { ativo: atual.ativo },
        depois: { ativo: atualizado.ativo },
      });
      return atualizado;
    });
  }

  async desativar(id: number, ator: AtorUsuario = {}): Promise<UsuarioPublico> {
    this.exigirAtorGestorSeInformado(ator);
    const db = this.repo.exigirBanco();
    const resultado = await db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Usuário não encontrado");
      }
      if (atual.perfil === "gestor" && atual.ativo) {
        const gestores = await this.repo.contarGestoresAtivos(tx);
        if (gestores <= 1) {
          throw new DominioErro("REGRA_NEGOCIO", "Não é possível desativar o último gestor ativo");
        }
      }
      const atualizado = await this.repo.definirAtivo(id, false, tx);
      if (!atualizado) {
        throw new DominioErro("NAO_ENCONTRADO", "Usuário não encontrado");
      }
      await this.sessoesRepo.revogarTodasDoUsuario(id, this.relogio.agora(), tx);
      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "usuario",
        entidadeId: id,
        antes: { ativo: atual.ativo },
        depois: { ativo: atualizado.ativo },
      });
      return atualizado;
    });
    invalidarCacheSessaoPorUsuario(id);
    return resultado;
  }

  async gerarNovaSenhaTemporaria(
    id: number,
    ator: AtorUsuario = {},
  ): Promise<{ senhaTemporaria: string }> {
    this.exigirAtorGestorSeInformado(ator);
    const db = this.repo.exigirBanco();
    const senhaTemporaria = gerarSenhaTemporaria();
    const senhaHash = await hashSenha(senhaTemporaria);

    await db.transaction().execute(async (tx) => {
      const atualizado = await this.repo.atualizarSenha(id, senhaHash, true, tx);
      if (!atualizado) {
        throw new DominioErro("NAO_ENCONTRADO", "Usuário não encontrado");
      }
      await this.sessoesRepo.revogarTodasDoUsuario(id, this.relogio.agora(), tx);
      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "usuario",
        entidadeId: id,
        antes: null,
        depois: { senha_temporaria_gerada: true },
      });
    });

    invalidarCacheSessaoPorUsuario(id);
    return { senhaTemporaria };
  }
}
