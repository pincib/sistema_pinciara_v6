import { describe, expect, it } from "vitest";
import { ehHostLocal, exigirBancoLocalOuConfirmado, mascararUrlBanco } from "./db-env.ts";

describe("db-env — trava contra banco remoto", () => {
  const senhaSecreta = "S3nhaSuperSecreta_99";
  const urlLocalhost = `postgres://pinciara:${senhaSecreta}@localhost:5436/pinciara_test`;
  const urlIpv4Local = `postgres://pinciara:${senhaSecreta}@127.0.0.1:5436/pinciara_test`;
  const urlIpv6Local = `postgres://pinciara:${senhaSecreta}@[::1]:5436/pinciara_test`;
  const urlSupabase = `postgresql://postgres.proj:${senhaSecreta}@aws-0-sa-east-1.pooler.supabase.com:6543/postgres`;

  it("reconhece localhost, 127.0.0.1 e ::1 como hosts locais e rejeita host remoto", () => {
    expect(ehHostLocal(urlLocalhost)).toBe(true);
    expect(ehHostLocal(urlIpv4Local)).toBe(true);
    expect(ehHostLocal(urlIpv6Local)).toBe(true);
    expect(ehHostLocal(urlSupabase)).toBe(false);
    expect(ehHostLocal("url-invalida")).toBe(false);
  });

  it("mascara URL exibindo apenas host:porta/banco sem vazar usuário ou senha", () => {
    const mascarada = mascararUrlBanco(urlSupabase);
    expect(mascarada).toBe("aws-0-sa-east-1.pooler.supabase.com:6543/postgres");
    expect(mascarada).not.toContain(senhaSecreta);
    expect(mascarada).not.toContain("postgres.proj");
  });

  it("aceita localhost e 127.0.0.1 sem flags extras", () => {
    expect(() =>
      exigirBancoLocalOuConfirmado(urlLocalhost, { argv: ["node", "script.ts"], env: {} }),
    ).not.toThrow();
    expect(() =>
      exigirBancoLocalOuConfirmado(urlIpv4Local, { argv: ["node", "script.ts"], env: {} }),
    ).not.toThrow();
    expect(() =>
      exigirBancoLocalOuConfirmado(urlIpv6Local, { argv: ["node", "script.ts"], env: {} }),
    ).not.toThrow();
  });

  it("bloqueia host remoto sem confirmação e nunca vaza a senha no erro", () => {
    let mensagem = "";
    try {
      exigirBancoLocalOuConfirmado(urlSupabase, { argv: ["node", "script.ts"], env: {} });
    } catch (erro) {
      mensagem = erro instanceof Error ? erro.message : String(erro);
    }
    expect(mensagem).toMatch(/remoto/i);
    expect(mensagem).toContain("aws-0-sa-east-1.pooler.supabase.com:6543/postgres");
    expect(mensagem).not.toContain(senhaSecreta);
    expect(mensagem).not.toContain("postgres.proj");
  });

  it("libera host remoto com --producao ou PERMITIR_BANCO_REMOTO=true", () => {
    expect(() =>
      exigirBancoLocalOuConfirmado(urlSupabase, {
        argv: ["node", "script.ts", "--producao"],
        env: {},
      }),
    ).not.toThrow();
    expect(() =>
      exigirBancoLocalOuConfirmado(urlSupabase, {
        argv: ["node", "script.ts"],
        env: { PERMITIR_BANCO_REMOTO: "true" },
      }),
    ).not.toThrow();
  });
});
