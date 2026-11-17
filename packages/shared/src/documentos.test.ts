import { describe, expect, it } from "vitest";
import {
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

  it("normaliza telefone brasileiro garantindo DDI 55", () => {
    expect(normalizarTelefoneBr("(21) 99988-7766")).toBe("5521999887766");
    expect(normalizarTelefoneBr("21 2610-1234")).toBe("552126101234");
    expect(normalizarTelefoneBr("+55 (21) 99988-7766")).toBe("5521999887766");
    expect(() => normalizarTelefoneBr("123")).toThrow();
    expect(() => normalizarTelefoneBr("5500999887766")).toThrow();
  });
});
