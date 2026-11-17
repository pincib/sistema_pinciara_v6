import { Inject, Injectable } from "@nestjs/common";
import { type AtualizarUsuarioInput, type CriarUsuarioInput, DominioErro } from "@pinciara/shared";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import { gerarSenhaTemporaria, hashSenha } from "../../shared-kernel/senha.js";
import { SessoesRepository } from "../auth/sessoes.repository.js";
import { type UsuarioPublico, UsuariosRepository } from "./usuarios.repository.js";

@Injectable()
export class UsuariosService {
  constructor(
    @Inject(UsuariosRepository) private readonly repo: UsuariosRepository,
    @Inject(SessoesRepository) private readonly sessoesRepo: SessoesRepository,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
  ) {}

  async listar(): Promise<UsuarioPublico[]> {
    return this.repo.listar();
  }

  async criar(
    dados: CriarUsuarioInput,
  ): Promise<{ usuario: UsuarioPublico; senhaTemporaria: string }> {
    const db = this.repo.exigirBanco();
    const emailLower = dados.email.trim().toLowerCase();
    const senhaTemporaria = gerarSenhaTemporaria();
    const senhaHash = await hashSenha(senhaTemporaria);

    const usuario = await db.transaction().execute(async (tx) => {
      const existente = await this.repo.buscarPorEmail(emailLower, tx);
      if (existente) {
        throw new DominioErro("REGRA_NEGOCIO", "E-mail já cadastrado");
      }

      return this.repo.inserir(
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
    });

    return { usuario, senhaTemporaria };
  }

  async atualizar(id: number, dados: AtualizarUsuarioInput): Promise<UsuarioPublico> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Usuário não encontrado");
      }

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
      return alterado;
    });
  }

  async ativar(id: number): Promise<UsuarioPublico> {
    const atualizado = await this.repo.definirAtivo(id, true);
    if (!atualizado) {
      throw new DominioErro("NAO_ENCONTRADO", "Usuário não encontrado");
    }
    return atualizado;
  }

  async desativar(id: number): Promise<UsuarioPublico> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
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
      return atualizado;
    });
  }

  async gerarNovaSenhaTemporaria(id: number): Promise<{ senhaTemporaria: string }> {
    const db = this.repo.exigirBanco();
    const senhaTemporaria = gerarSenhaTemporaria();
    const senhaHash = await hashSenha(senhaTemporaria);

    await db.transaction().execute(async (tx) => {
      const atualizado = await this.repo.atualizarSenha(id, senhaHash, true, tx);
      if (!atualizado) {
        throw new DominioErro("NAO_ENCONTRADO", "Usuário não encontrado");
      }
    });

    return { senhaTemporaria };
  }
}
