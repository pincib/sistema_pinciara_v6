import { afterEach, describe, expect, it, vi } from "vitest";
import { definirTokenCsrf, type ErroApiCliente, obterTokenCsrf, requisitarApi } from "./cliente.js";

describe("cliente HTTP tipado", () => {
  afterEach(() => {
    definirTokenCsrf(null);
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
});
