import { createSign } from "node:crypto";
import { Readable } from "node:stream";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { DominioErro } from "@pinciara/shared";
import type { ArmazenamentoAnexos, SessaoUploadCriada } from "./armazenamento.port.js";

const URL_TOKEN = "https://oauth2.googleapis.com/token";
const URL_ARQUIVOS = "https://www.googleapis.com/drive/v3/files";
const URL_UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";

// Formatos que o próprio Google gera: chave de conta de serviço ou "authorized_user" (OAuth de conta Gmail).
type CredencialGoogle =
  | { type: "service_account"; client_email: string; private_key: string }
  | { type: "authorized_user"; client_id: string; client_secret: string; refresh_token: string };

export interface ConfigDrive {
  credencial: CredencialGoogle;
  pastaId: string;
  /** Origem do navegador (APP_URL); o Google libera CORS do upload direto só para ela. */
  origemApp: string | undefined;
  fetch?: typeof fetch;
}

/** Aceita o JSON puro ou em base64 (mais fácil de colar em variável de ambiente). */
export function lerCredencialGoogle(bruto: string): CredencialGoogle {
  const texto = bruto.trim().startsWith("{")
    ? bruto
    : Buffer.from(bruto.trim(), "base64").toString("utf8");
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(texto) as Record<string, unknown>;
  } catch {
    throw new Error("GOOGLE_CREDENCIAL não é um JSON válido (nem em base64)");
  }
  if (
    json.type === "service_account" &&
    typeof json.client_email === "string" &&
    typeof json.private_key === "string"
  ) {
    return {
      type: "service_account",
      client_email: json.client_email,
      private_key: json.private_key,
    };
  }
  if (
    json.type === "authorized_user" &&
    typeof json.client_id === "string" &&
    typeof json.client_secret === "string" &&
    typeof json.refresh_token === "string"
  ) {
    return {
      type: "authorized_user",
      client_id: json.client_id,
      client_secret: json.client_secret,
      refresh_token: json.refresh_token,
    };
  }
  throw new Error("GOOGLE_CREDENCIAL precisa ser do tipo service_account ou authorized_user");
}

function base64Url(dados: string | Buffer): string {
  return Buffer.from(dados).toString("base64url");
}

export class DriveArmazenamento implements ArmazenamentoAnexos {
  private token: { valor: string; expiraEm: number } | null = null;
  private readonly fetch: typeof fetch;

  constructor(private readonly config: ConfigDrive) {
    this.fetch = config.fetch ?? globalThis.fetch;
  }

  private async obterToken(): Promise<string> {
    if (this.token && this.token.expiraEm > Date.now() + 60_000) {
      return this.token.valor;
    }
    const c = this.config.credencial;
    let corpo: URLSearchParams;
    if (c.type === "service_account") {
      const agora = Math.floor(Date.now() / 1000);
      const cabecalho = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
      const carga = base64Url(
        JSON.stringify({
          iss: c.client_email,
          scope: "https://www.googleapis.com/auth/drive",
          aud: URL_TOKEN,
          iat: agora,
          exp: agora + 3600,
        }),
      );
      const assinatura = createSign("RSA-SHA256")
        .update(`${cabecalho}.${carga}`)
        .sign(c.private_key, "base64url");
      corpo = new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: `${cabecalho}.${carga}.${assinatura}`,
      });
    } else {
      corpo = new URLSearchParams({
        grant_type: "refresh_token",
        client_id: c.client_id,
        client_secret: c.client_secret,
        refresh_token: c.refresh_token,
      });
    }
    const res = await this.fetch(URL_TOKEN, { method: "POST", body: corpo });
    if (!res.ok) {
      throw new DominioErro("DESLIGADO", "Não foi possível autenticar no Google Drive", {
        detalhes: { status: res.status },
      });
    }
    const json = (await res.json()) as { access_token: string; expires_in: number };
    this.token = { valor: json.access_token, expiraEm: Date.now() + json.expires_in * 1000 };
    return json.access_token;
  }

  private async chamar(url: string, init: RequestInit = {}): Promise<Response> {
    const cabecalhos = new Headers(init.headers);
    cabecalhos.set("Authorization", `Bearer ${await this.obterToken()}`);
    const res = await this.fetch(url, { ...init, headers: cabecalhos });
    if (res.status === 404) {
      throw new DominioErro("NAO_ENCONTRADO", "Arquivo não encontrado no Google Drive");
    }
    if (!res.ok) {
      throw new DominioErro("DESLIGADO", "Falha ao acessar o Google Drive", {
        detalhes: { status: res.status },
      });
    }
    return res;
  }

  async iniciarSessaoUpload(entrada: {
    nomeArquivo: string;
    mime: string;
    tamanhoBytes: number;
  }): Promise<SessaoUploadCriada> {
    // Cria o arquivo vazio antes para já ter o ID (gravado no banco ao abrir a sessão).
    const criado = await this.chamar(`${URL_ARQUIVOS}?supportsAllDrives=true&fields=id`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: entrada.nomeArquivo,
        parents: [this.config.pastaId],
        mimeType: entrada.mime,
      }),
    });
    const { id } = (await criado.json()) as { id: string };

    try {
      const cabecalhos: Record<string, string> = {
        "Content-Type": "application/json",
        "X-Upload-Content-Type": entrada.mime,
        "X-Upload-Content-Length": String(entrada.tamanhoBytes),
      };
      if (this.config.origemApp) {
        cabecalhos.Origin = this.config.origemApp;
      }
      const sessao = await this.chamar(
        `${URL_UPLOAD}/${encodeURIComponent(id)}?uploadType=resumable&supportsAllDrives=true`,
        { method: "PATCH", headers: cabecalhos, body: "{}" },
      );
      const uploadUrl = sessao.headers.get("Location");
      if (!uploadUrl) {
        throw new DominioErro("DESLIGADO", "Google Drive não devolveu o endereço de upload");
      }
      return { driveFileId: id, uploadUrl };
    } catch (erro) {
      await this.apagarArquivo(id).catch(() => {});
      throw erro;
    }
  }

  async lerArquivo(driveFileId: string): Promise<Buffer> {
    const res = await this.chamar(
      `${URL_ARQUIVOS}/${encodeURIComponent(driveFileId)}?alt=media&supportsAllDrives=true`,
    );
    return Buffer.from(await res.arrayBuffer());
  }

  async apagarArquivo(driveFileId: string): Promise<void> {
    try {
      await this.chamar(
        `${URL_ARQUIVOS}/${encodeURIComponent(driveFileId)}?supportsAllDrives=true`,
        { method: "DELETE" },
      );
    } catch (erro) {
      if (!(erro instanceof DominioErro && erro.codigo === "NAO_ENCONTRADO")) {
        throw erro;
      }
    }
  }

  async abrirStreamDownload(driveFileId: string): Promise<Readable> {
    const res = await this.chamar(
      `${URL_ARQUIVOS}/${encodeURIComponent(driveFileId)}?alt=media&supportsAllDrives=true`,
    );
    if (!res.body) {
      return Readable.from(Buffer.alloc(0));
    }
    return Readable.fromWeb(res.body as unknown as WebReadableStream);
  }
}
