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

  it("protege PII, dados bancários e CPFs em textos livres na auditoria", () => {
    const resultado = sanitizarParaAuditoria({
      email: "mariana@exemplo.local",
      rg: "12345678-9",
      telefone: "5521999887766",
      pix_chave: "mariana@pix.local",
      banco: "001",
      agencia: "1234",
      conta: "99999-0",
      renda_centavos: "800000",
      patrimonio_centavos: "50000000",
      endereco: { logradouro: "Rua A" },
      observacoes: "Cliente CPF 529.982.247-25 ligou hoje",
    });

    expect(resultado).toEqual({
      email: "m***@exemplo.local",
      rg: "[PROTEGIDO]",
      telefone: "[PROTEGIDO]",
      pix_chave: "[PROTEGIDO]",
      banco: "[PROTEGIDO]",
      agencia: "[PROTEGIDO]",
      conta: "[PROTEGIDO]",
      renda_centavos: "[PROTEGIDO]",
      patrimonio_centavos: "[PROTEGIDO]",
      endereco: "[PROTEGIDO]",
      observacoes: "Cliente CPF ***.***.247-** ligou hoje",
    });
  });
});
