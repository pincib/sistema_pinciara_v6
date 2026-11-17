import { describe, expect, it } from "vitest";
import { mascararCpfCnpj, sanitizarParaAuditoria } from "./mascaramento.js";

describe("mascaramento", () => {
  it("mascara CPF sem revelar os 6 primeiros dígitos nem os 2 últimos", () => {
    const mascarado = mascararCpfCnpj("12345678901");
    expect(mascarado).toBe("***.***.789-**");
    expect(mascarado).not.toContain("123456");
    expect(mascarado).not.toContain("01");
    expect(mascararCpfCnpj("123.456.789-01")).toBe("***.***.789-**");
  });

  it("mascara CNPJ sem revelar os 8 primeiros dígitos nem os 2 últimos", () => {
    const mascarado = mascararCpfCnpj("12345678000199");
    expect(mascarado).toBe("**.***.***/0001-**");
    expect(mascarado).not.toContain("12345678");
    expect(mascarado).not.toContain("99");
  });

  it("mascara completamente documento com tamanho inválido", () => {
    expect(mascararCpfCnpj("12345")).toBe("***");
    expect(mascararCpfCnpj("")).toBe("***");
  });

  it("sanitiza objetos para auditoria mascarando documentos e omitindo segredos", () => {
    const resultado = sanitizarParaAuditoria({
      nome: "Pessoa Exemplo",
      cpf_cnpj: "12345678901",
      senha: "segredo-super-secreto",
      senhaHash: "hash",
      token: "tok123",
      csrf: "csrf123",
      aninhado: {
        cpf: "98765432100",
        chaveSecreta: "x",
      },
    });

    expect(resultado).toEqual({
      nome: "Pessoa Exemplo",
      cpf_cnpj: "***.***.789-**",
      senha: "[OMITIDO]",
      senhaHash: "[OMITIDO]",
      token: "[OMITIDO]",
      csrf: "[OMITIDO]",
      aninhado: {
        cpf: "***.***.321-**",
        chaveSecreta: "[OMITIDO]",
      },
    });
  });
});
