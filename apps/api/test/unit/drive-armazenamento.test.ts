import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { criarArmazenamentoAnexos } from "../../src/anexos/anexos.module.js";
import { DriveArmazenamentoDesligado } from "../../src/anexos/armazenamento.port.js";
import { DriveArmazenamento, lerCredencialGoogle } from "../../src/anexos/drive-armazenamento.js";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const contaServico = {
  type: "service_account" as const,
  client_email: "robo@projeto.iam.gserviceaccount.com",
  private_key: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
};

function fetchFalso() {
  const chamadas: Array<{ url: string; init: RequestInit | undefined }> = [];
  const fn = (async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    chamadas.push({ url: u, init });
    if (u.includes("oauth2")) {
      return Response.json({ access_token: "tok", expires_in: 3600 });
    }
    if (init?.method === "POST") {
      return Response.json({ id: "arq123" });
    }
    if (init?.method === "PATCH") {
      return new Response(null, { headers: { Location: "https://upload.google/sessao" } });
    }
    if (init?.method === "DELETE") {
      return new Response(null, { status: 404 });
    }
    return new Response(Buffer.from("conteudo"));
  }) as typeof fetch;
  return { fn, chamadas };
}

describe("DriveArmazenamento", () => {
  it("cria o arquivo, abre sessão resumable com Origin e reusa o token", async () => {
    const { fn, chamadas } = fetchFalso();
    const drive = new DriveArmazenamento({
      credencial: contaServico,
      pastaId: "pasta1",
      origemApp: "https://app.exemplo.com",
      fetch: fn,
    });

    const sessao = await drive.iniciarSessaoUpload({
      nomeArquivo: "foto.jpg",
      mime: "image/jpeg",
      tamanhoBytes: 10,
    });
    expect(sessao).toEqual({ driveFileId: "arq123", uploadUrl: "https://upload.google/sessao" });

    const criar = chamadas.find((c) => c.init?.method === "POST" && !c.url.includes("oauth2"));
    expect(JSON.parse(String(criar?.init?.body))).toMatchObject({ parents: ["pasta1"] });
    const patch = chamadas.find((c) => c.init?.method === "PATCH");
    const cab = new Headers(patch?.init?.headers);
    expect(cab.get("Origin")).toBe("https://app.exemplo.com");
    expect(cab.get("X-Upload-Content-Length")).toBe("10");
    expect(cab.get("Authorization")).toBe("Bearer tok");

    expect((await drive.lerArquivo("arq123")).toString()).toBe("conteudo");
    await expect(drive.apagarArquivo("sumiu")).resolves.toBeUndefined();
    expect(chamadas.filter((c) => c.url.includes("oauth2"))).toHaveLength(1);
  });

  it("aceita credencial em base64 e rejeita formato desconhecido", () => {
    const b64 = Buffer.from(JSON.stringify(contaServico)).toString("base64");
    expect(lerCredencialGoogle(b64).type).toBe("service_account");
    expect(() => lerCredencialGoogle('{"type":"outro"}')).toThrow();
  });

  it("fábrica usa o Drive só quando configurado", () => {
    const credencial = JSON.stringify(contaServico);
    expect(criarArmazenamentoAnexos({ NODE_ENV: "production" })).toBeInstanceOf(
      DriveArmazenamentoDesligado,
    );
    expect(
      criarArmazenamentoAnexos({
        NODE_ENV: "production",
        GOOGLE_CREDENCIAL: credencial,
        GOOGLE_DRIVE_PASTA_ID: "p",
      }),
    ).toBeInstanceOf(DriveArmazenamento);
  });
});
