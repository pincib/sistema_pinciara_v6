import { afterEach, describe, expect, it, vi } from "vitest";
import {
  definirTokenCsrf,
  type ErroApiCliente,
  obterTokenCsrf,
  registrarHandlerNaoAutenticado,
  requisitarApi,
} from "./cliente.js";

describe("cliente HTTP tipado", () => {
  afterEach(() => {
    definirTokenCsrf(null);
    registrarHandlerNaoAutenticado(null);
    vi.restoreAllMocks();
  });

  it("envia X-CSRF-Token em mutações quando definido e mapeia erro da API", async () => {
    definirTokenCsrf("csrf-segredo-123");
    expect(obterTokenCsrf()).toBe("csrf-segredo-123");

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await requisitarApi<{ ok: boolean }>("/teste", {
      metodo: "POST",
      corpo: { nome: "Imóvel" },
    });

    expect(res).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/teste");
    expect(init.credentials).toBe("include");
    const headers = new Headers(init.headers);
    expect(headers.get("X-CSRF-Token")).toBe("csrf-segredo-123");

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          erro: {
            codigo: "VALIDACAO",
            mensagem: "Dados inválidos",
            campos: { nome: "Obrigatório" },
            correlacao: "corr-1",
          },
        }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(requisitarApi("/teste", { metodo: "POST", corpo: {} })).rejects.toMatchObject({
      name: "ErroApiCliente",
      codigo: "VALIDACAO",
      status: 400,
      campos: { nome: "Obrigatório" },
      correlacao: "corr-1",
    } satisfies Partial<ErroApiCliente>);
  });

  it("A-7.2: trata resposta HTML não-JSON (502) sem SyntaxError e dispara handler global em 401", async () => {
    definirTokenCsrf("csrf-ativo");
    const on401 = vi.fn();
    registrarHandlerNaoAutenticado(on401);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response("<html><body>502 Bad Gateway</body></html>", {
          status: 502,
          headers: { "Content-Type": "text/html" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ erro: { codigo: "NAO_AUTENTICADO", mensagem: "Sessão expirada" } }),
          { status: 401, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(requisitarApi("/imoveis")).rejects.toMatchObject({
      name: "ErroApiCliente",
      status: 502,
      codigo: "DESCONHECIDO",
    } satisfies Partial<ErroApiCliente>);
    expect(on401).not.toHaveBeenCalled();

    await expect(requisitarApi("/imoveis")).rejects.toMatchObject({
      name: "ErroApiCliente",
      status: 401,
      codigo: "NAO_AUTENTICADO",
    } satisfies Partial<ErroApiCliente>);
    expect(on401).toHaveBeenCalledTimes(1);
    expect(obterTokenCsrf()).toBeNull();
  });
});
