import { describe, expect, it } from "vitest";
import { criptografarBackup, descriptografarBackup, ehBackupCriptografado } from "./backup-lib.ts";

describe("Criptografia AES-256-GCM de backups locais", () => {
  it("criptografa e descriptografa preservando bytes e rejeita chave errada ou adulteração", () => {
    const segredo = "chave-backup-producao-super-segura-2026";
    const dumpFalso = Buffer.from("PGDMP_dados_sensiveis_cpf_52998224725_pix_chave", "utf8");

    const cifrado = criptografarBackup(dumpFalso, segredo);
    expect(ehBackupCriptografado(cifrado)).toBe(true);
    expect(ehBackupCriptografado(dumpFalso)).toBe(false);
    expect(cifrado.toString("utf8")).not.toContain("52998224725");
    expect(cifrado.toString("utf8")).not.toContain("pix_chave");

    const restaurado = descriptografarBackup(cifrado, segredo);
    expect(restaurado.equals(dumpFalso)).toBe(true);

    // Chave errada deve falhar na verificação GCM
    expect(() => descriptografarBackup(cifrado, "outra-chave-totalmente-diferente")).toThrow();

    // Adulteração de 1 byte no ciphertext deve falhar na verificação GCM
    const adulterado = Buffer.from(cifrado);
    adulterado[adulterado.length - 1] = (adulterado[adulterado.length - 1] ?? 0) ^ 0xff;
    expect(() => descriptografarBackup(adulterado, segredo)).toThrow();

    // Chave muito curta deve ser rejeitada
    expect(() => criptografarBackup(dumpFalso, "curta")).toThrow(/16 caracteres/i);
  });
});
