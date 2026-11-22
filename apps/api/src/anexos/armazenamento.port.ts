import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { Injectable } from "@nestjs/common";
import { DominioErro } from "@pinciara/shared";

export const ARMAZENAMENTO_ANEXOS_TOKEN = Symbol("ARMAZENAMENTO_ANEXOS_TOKEN");

export interface SessaoUploadCriada {
  driveFileId: string;
  uploadUrl: string;
}

export interface ArmazenamentoAnexos {
  iniciarSessaoUpload(entrada: {
    nomeArquivo: string;
    mime: string;
    tamanhoBytes: number;
  }): Promise<SessaoUploadCriada>;
  lerArquivo(driveFileId: string): Promise<Buffer>;
  apagarArquivo(driveFileId: string): Promise<void>;
  abrirStreamDownload(driveFileId: string): Promise<Readable>;
}

@Injectable()
export class MemoriaArmazenamento implements ArmazenamentoAnexos {
  private readonly arquivos = new Map<string, Buffer>();

  async iniciarSessaoUpload(): Promise<SessaoUploadCriada> {
    const driveFileId = `mem_${randomUUID()}`;
    return {
      driveFileId,
      uploadUrl: `memory://upload/${driveFileId}`,
    };
  }

  gravarBytes(driveFileId: string, bytes: Buffer): void {
    this.arquivos.set(driveFileId, Buffer.from(bytes));
  }

  async lerArquivo(driveFileId: string): Promise<Buffer> {
    const buf = this.arquivos.get(driveFileId);
    if (!buf) {
      throw new DominioErro("NAO_ENCONTRADO", "Arquivo ainda não enviado para a sessão de upload");
    }
    return buf;
  }

  async apagarArquivo(driveFileId: string): Promise<void> {
    this.arquivos.delete(driveFileId);
  }

  async abrirStreamDownload(driveFileId: string): Promise<Readable> {
    const buf = await this.lerArquivo(driveFileId);
    return Readable.from(buf);
  }
}

@Injectable()
export class DriveArmazenamentoDesligado implements ArmazenamentoAnexos {
  private readonly motivo =
    "Google Drive (Shared Drive / Service Account) aguardando configuração de credenciais (P4); armazenamento em memória bloqueado em produção";

  async iniciarSessaoUpload(): Promise<SessaoUploadCriada> {
    throw new DominioErro("DESLIGADO", this.motivo);
  }

  async lerArquivo(): Promise<Buffer> {
    throw new DominioErro("DESLIGADO", this.motivo);
  }

  async apagarArquivo(): Promise<void> {
    throw new DominioErro("DESLIGADO", this.motivo);
  }

  async abrirStreamDownload(): Promise<Readable> {
    throw new DominioErro("DESLIGADO", this.motivo);
  }
}
