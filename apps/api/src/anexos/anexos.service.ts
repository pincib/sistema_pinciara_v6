import { createHash } from "node:crypto";
import type { Readable } from "node:stream";
import { Inject, Injectable } from "@nestjs/common";
import {
  type CriarSessaoAnexoInput,
  DominioErro,
  type EntidadeAnexo,
  type PerfilUsuario,
  TAMANHO_MAXIMO_ANEXO_BYTES,
} from "@pinciara/shared";
import { type AtorAuditoria, AuditoriaService } from "../nucleo/auditoria/auditoria.service.js";
import { type AnexoDto, AnexosRepository } from "./anexos.repository.js";
import { AnexosVoterService } from "./anexos.voter.js";
import { ARMAZENAMENTO_ANEXOS_TOKEN, type ArmazenamentoAnexos } from "./armazenamento.port.js";
import { sanitizarNomeArquivoDownload, validarMagicBytesEExtensao } from "./magic-bytes.js";

@Injectable()
export class AnexosService {
  constructor(
    @Inject(AnexosRepository) private readonly repo: AnexosRepository,
    @Inject(ARMAZENAMENTO_ANEXOS_TOKEN) private readonly storage: ArmazenamentoAnexos,
    @Inject(AnexosVoterService) private readonly voter: AnexosVoterService,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  async listarPorEntidade(
    entidadeTipo: EntidadeAnexo,
    entidadeId: number,
    usuario: { id: number; perfil: PerfilUsuario },
  ): Promise<AnexoDto[]> {
    await this.voter.exigirAcessoEntidadeDona({
      entidadeTipo,
      entidadeId,
      acao: "ler",
      usuarioId: usuario.id,
      perfil: usuario.perfil,
      verificarExistenciaEntidade: true,
    });
    return this.repo.listarPorEntidade(entidadeTipo, entidadeId);
  }

  async criarSessao(
    dados: CriarSessaoAnexoInput,
    ator: AtorAuditoria & { usuarioId: number; perfil: PerfilUsuario },
  ): Promise<{ anexo: AnexoDto; uploadUrl: string }> {
    await this.voter.exigirAcessoEntidadeDona({
      entidadeTipo: dados.entidade_tipo,
      entidadeId: dados.entidade_id,
      acao: "escrever",
      usuarioId: ator.usuarioId,
      perfil: ator.perfil,
      verificarExistenciaEntidade: true,
    });

    const sessaoStorage = await this.storage.iniciarSessaoUpload({
      nomeArquivo: dados.nome_original,
      mime: dados.mime_declarado,
      tamanhoBytes: dados.tamanho_bytes,
    });

    const db = this.repo.exigirBanco();
    let anexo: AnexoDto;
    try {
      anexo = await db.transaction().execute(async (tx) => {
        const inserido = await this.repo.inserirSessao(
          {
            entidade_tipo: dados.entidade_tipo,
            entidade_id: dados.entidade_id,
            categoria: dados.categoria,
            nome_original: dados.nome_original,
            mime: dados.mime_declarado,
            tamanho_bytes: dados.tamanho_bytes,
            drive_file_id: sessaoStorage.driveFileId,
            criado_por: ator.usuarioId,
          },
          tx,
        );

        await this.auditoria.registrar(tx, {
          usuarioId: ator.usuarioId,
          ip: ator.ip ?? null,
          acao: "criar",
          entidade: "anexo",
          entidadeId: inserido.id,
          antes: null,
          depois: {
            entidade_tipo: inserido.entidade_tipo,
            entidade_id: inserido.entidade_id,
            categoria: inserido.categoria,
            tamanho_bytes: inserido.tamanho_bytes,
            status: inserido.status,
          },
        });

        return inserido;
      });
    } catch (erro) {
      await this.storage.apagarArquivo(sessaoStorage.driveFileId).catch(() => {});
      throw erro;
    }

    return { anexo, uploadUrl: sessaoStorage.uploadUrl };
  }

  async confirmarUpload(
    id: number,
    ator: AtorAuditoria & { usuarioId: number; perfil: PerfilUsuario },
  ): Promise<AnexoDto> {
    const db = this.repo.exigirBanco();
    const atual = await this.repo.buscarPorId(id);
    if (!atual) {
      throw new DominioErro("NAO_ENCONTRADO", "Anexo não encontrado");
    }

    await this.voter.exigirAcessoEntidadeDona({
      entidadeTipo: atual.entidade_tipo,
      entidadeId: atual.entidade_id,
      acao: "escrever",
      usuarioId: ator.usuarioId,
      perfil: ator.perfil,
      verificarExistenciaEntidade: true,
    });

    if (atual.status !== "pendente_confirmacao") {
      throw new DominioErro("REGRA_NEGOCIO", `Anexo já está em estado '${atual.status}'`);
    }

    const buffer = await this.storage.lerArquivo(atual.drive_file_id);

    let mimeDetectado: string;
    let sha256: string;
    try {
      if (buffer.length === 0 || buffer.length > TAMANHO_MAXIMO_ANEXO_BYTES) {
        throw new DominioErro("VALIDACAO", "Tamanho do arquivo enviado excede o limite de 10 MB");
      }

      mimeDetectado = validarMagicBytesEExtensao(buffer, atual.nome_original);
      sha256 = createHash("sha256").update(buffer).digest("hex");
    } catch (erro) {
      await this.storage.apagarArquivo(atual.drive_file_id).catch(() => {});
      await db.transaction().execute(async (tx) => {
        await this.repo.atualizarConfirmacao(id, { status: "rejeitado" }, tx);
        await this.auditoria.registrar(tx, {
          usuarioId: ator.usuarioId,
          ip: ator.ip ?? null,
          acao: "alterar",
          entidade: "anexo",
          entidadeId: id,
          antes: { status: atual.status },
          depois: { status: "rejeitado" },
        });
      });
      throw erro;
    }

    return db.transaction().execute(async (tx) => {
      const confirmado = await this.repo.atualizarConfirmacao(
        id,
        {
          status: "disponivel",
          mime: mimeDetectado,
          tamanho_bytes: buffer.length,
          sha256,
        },
        tx,
      );
      if (!confirmado) {
        throw new DominioErro("REGRA_NEGOCIO", "Anexo já foi confirmado ou não está mais pendente");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "anexo",
        entidadeId: id,
        antes: { status: atual.status },
        depois: { status: confirmado.status, mime: confirmado.mime, sha256: confirmado.sha256 },
      });

      return confirmado;
    });
  }

  async buscarMetadados(
    id: number,
    usuario: { id: number; perfil: PerfilUsuario },
  ): Promise<AnexoDto> {
    const anexo = await this.repo.buscarPorId(id);
    if (!anexo) {
      throw new DominioErro("NAO_ENCONTRADO", "Anexo não encontrado");
    }

    await this.voter.exigirAcessoEntidadeDona({
      entidadeTipo: anexo.entidade_tipo,
      entidadeId: anexo.entidade_id,
      acao: "ler",
      usuarioId: usuario.id,
      perfil: usuario.perfil,
      verificarExistenciaEntidade: true,
    });

    return anexo;
  }

  async baixarStream(
    id: number,
    ator: AtorAuditoria & { usuarioId: number; perfil: PerfilUsuario },
  ): Promise<{ stream: Readable; mime: string; nomeDownload: string; tamanhoBytes: number }> {
    const anexo = await this.buscarMetadados(id, {
      id: ator.usuarioId,
      perfil: ator.perfil,
    });

    if (anexo.status !== "disponivel") {
      throw new DominioErro("REGRA_NEGOCIO", "Anexo ainda não confirmado para download");
    }

    const stream = await this.storage.abrirStreamDownload(anexo.drive_file_id);
    const db = this.repo.exigirBanco();
    await this.auditoria.registrar(db, {
      usuarioId: ator.usuarioId,
      ip: ator.ip ?? null,
      acao: "download_anexo",
      entidade: "anexo",
      entidadeId: id,
      antes: null,
      depois: {
        entidade_tipo: anexo.entidade_tipo,
        entidade_id: anexo.entidade_id,
        categoria: anexo.categoria,
      },
    });

    return {
      stream,
      mime: anexo.mime,
      nomeDownload: sanitizarNomeArquivoDownload(anexo.nome_original),
      tamanhoBytes: anexo.tamanho_bytes,
    };
  }

  async apagarParaLixeira(
    id: number,
    ator: AtorAuditoria & { usuarioId: number; perfil: PerfilUsuario },
  ): Promise<void> {
    const db = this.repo.exigirBanco();
    const atual = await this.repo.buscarPorId(id);
    if (!atual) {
      throw new DominioErro("NAO_ENCONTRADO", "Anexo não encontrado");
    }

    await this.voter.exigirAcessoEntidadeDona({
      entidadeTipo: atual.entidade_tipo,
      entidadeId: atual.entidade_id,
      acao: "escrever",
      usuarioId: ator.usuarioId,
      perfil: ator.perfil,
      verificarExistenciaEntidade: true,
    });

    await db.transaction().execute(async (tx) => {
      await this.repo.moverParaLixeira(id, tx);
      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId,
        ip: ator.ip ?? null,
        acao: "apagar",
        entidade: "anexo",
        entidadeId: id,
        antes: atual,
        depois: null,
      });
    });
  }
}
