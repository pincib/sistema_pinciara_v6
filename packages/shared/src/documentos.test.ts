import { describe, expect, it } from "vitest";
import {
  formatarTelefoneBr,
  normalizarTelefoneBr,
  validarCnpj,
  validarCpf,
  validarCpfCnpjPorTipo,
} from "./documentos.js";

describe("documentos e telefone BR", () => {
  it("valida CPF com dígitos verificadores e recusa sequências repetidas", () => {
    expect(validarCpf("52998224725")).toBe("52998224725");
    expect(validarCpf("529.982.247-25")).toBe("52998224725");
    expect(() => validarCpf("11111111111")).toThrow();
    expect(() => validarCpf("52998224726")).toThrow();
    expect(() => validarCpf("12345")).toThrow();
  });

  it("valida CNPJ com dígitos verificadores e recusa sequências repetidas", () => {
    expect(validarCnpj("11222333000181")).toBe("11222333000181");
    expect(validarCnpj("11.222.333/0001-81")).toBe("11222333000181");
    expect(() => validarCnpj("00000000000000")).toThrow();
    expect(() => validarCnpj("11222333000182")).toThrow();
  });

  it("confere coerência entre tipo PF/PJ e CPF/CNPJ", () => {
    expect(validarCpfCnpjPorTipo("PF", "529.982.247-25")).toBe("52998224725");
    expect(validarCpfCnpjPorTipo("PJ", "11.222.333/0001-81")).toBe("11222333000181");
    expect(() => validarCpfCnpjPorTipo("PF", "11222333000181")).toThrow();
    expect(() => validarCpfCnpjPorTipo("PJ", "52998224725")).toThrow();
  });

  it("normaliza telefone brasileiro garantindo DDI 55 e regras ANATEL", () => {
    expect(normalizarTelefoneBr("(21) 99988-7766")).toBe("5521999887766");
    expect(normalizarTelefoneBr("21 2610-1234")).toBe("552126101234");
    expect(normalizarTelefoneBr("+55 (21) 99988-7766")).toBe("5521999887766");
    expect(() => normalizarTelefoneBr("123")).toThrow();
    expect(() => normalizarTelefoneBr("5500999887766")).toThrow();
    expect(() => normalizarTelefoneBr("(20) 99988-7766")).toThrow(/DDD inválido/);
    expect(() => normalizarTelefoneBr("(55) 2498-84889")).toThrow(/DDI 55/);
    expect(() => normalizarTelefoneBr("(55) 2196-46109")).toThrow(/DDI 55/);
    expect(() => normalizarTelefoneBr("(88) 8888-88885")).toThrow(/Celular inválido/);
    expect(() => normalizarTelefoneBr("(21) 1234-56789")).toThrow(/Celular inválido/);
    expect(() => normalizarTelefoneBr("(21) 1133-2211")).toThrow(/Telefone fixo inválido/);
    expect(() => normalizarTelefoneBr("(21) 9888-9726")).toThrow(/9º dígito/);
    expect(() => normalizarTelefoneBr("(21) 99999-9999")).toThrow(/sequência repetida/);
  });

  it("formata telefone brasileiro para exibição", () => {
    expect(formatarTelefoneBr("5521988932229")).toBe("(21) 98893-2229");
    expect(formatarTelefoneBr("552126161171")).toBe("(21) 2616-1171");
    expect(formatarTelefoneBr("21999990001")).toBe("(21) 99999-0001");
    expect(formatarTelefoneBr(null)).toBe("");
  });
});
