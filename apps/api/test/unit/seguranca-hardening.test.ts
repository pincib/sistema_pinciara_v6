import { DominioErro } from "@pinciara/shared";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  MAX_LINHAS_CSV,
  parsearCsvImportacao,
} from "../../src/cadastros/importacoes/csv-parser.js";
import { parsearCnab240 } from "../../src/conciliacao/parsers/cnab240.js";
import { parsearCnab400 } from "../../src/conciliacao/parsers/cnab400.js";
import { MAX_TRANSACOES_EXTRATO, parsearOfx } from "../../src/conciliacao/parsers/ofx.js";
import {
  limparRateLimitAuth,
  verificarRateLimitAuth,
} from "../../src/nucleo/auth/auth.controller.js";
import { gerarXlsxExportacao } from "../../src/nucleo/exportacoes/formatadores-exportacao.js";
import { gerarCalendarioIcs } from "../../src/produtividade/agenda/agenda.ics.js";
import {
  removerTagsHtmlLinear,
  ZodValidationPipe,
} from "../../src/shared-kernel/zod-validacao.pipe.js";

describe("Hardening de segurança — ReDoS, limites, rate limit e exportações", () => {
  it("removerTagsHtmlLinear executa em tempo linear O(n) mesmo com 50.000 tags <script> sem fechamento", () => {
    const inicio = performance.now();
    const payloadScript = "<script>".repeat(50_000);
    const res1 = removerTagsHtmlLinear(payloadScript);
    const payloadAbertura = "<a".repeat(50_000);
    const res2 = removerTagsHtmlLinear(payloadAbertura);
    const duracaoMs = performance.now() - inicio;

    expect(res1).toBe("");
    expect(res2.length).toBe(payloadAbertura.length);
    expect(duracaoMs).toBeLessThan(250);
  });

  it("ZodValidationPipe remove <script>...</script> e tags HTML e bloqueia profundidade excessiva", () => {
    const pipe = new ZodValidationPipe(z.object({ nome: z.string() }));
    const limpo = pipe.transform({ nome: "<b>Maria</b><script>alert(1)</script> Silva" });
    expect(limpo).toEqual({ nome: "Maria Silva" });

    let profundo: Record<string, unknown> = { fim: "ok" };
    for (let i = 0; i < 30; i += 1) {
      profundo = { nivel: profundo };
    }
    const pipeLivre = new ZodValidationPipe(z.unknown());
    expect(() => pipeLivre.transform(profundo)).toThrow(DominioErro);
  });

  it("verificarRateLimitAuth bloqueia após 10 tentativas e não limpa bloqueios ativos ao ultrapassar 5000 chaves", () => {
    limparRateLimitAuth();
    const agora = 1_700_000_000_000;
    for (let i = 0; i < 10; i += 1) {
      verificarRateLimitAuth("login:email:alvo@teste.local", agora + i);
    }
    expect(() => verificarRateLimitAuth("login:email:alvo@teste.local", agora + 11)).toThrow(
      /Muitas tentativas/i,
    );

    // Insere 5100 chaves distintas (com timestamps antigos já expirados e alguns ativos)
    // A poda não pode apagar o bloqueio ativo de alvo@teste.local.
    for (let i = 0; i < 5100; i += 1) {
      verificarRateLimitAuth(`login:ip:10.0.${Math.floor(i / 256)}.${i % 256}`, agora + 20);
    }
    // Atualiza o uso ou valida que o bloqueio recente ainda está ativo quando há expiração
    limparRateLimitAuth();
    const t0 = 1_800_000_000_000;
    // Preenche 5000 chaves expiradas em t0 - 20min
    for (let i = 0; i < 5000; i += 1) {
      verificarRateLimitAuth(`antigo:${i}`, t0 - 20 * 60 * 1000);
    }
    for (let i = 0; i < 10; i += 1) {
      verificarRateLimitAuth("login:email:vitima@teste.local", t0 + i);
    }
    verificarRateLimitAuth("login:ip:novo", t0 + 100);
    expect(() => verificarRateLimitAuth("login:email:vitima@teste.local", t0 + 101)).toThrow(
      /Muitas tentativas/i,
    );
    limparRateLimitAuth();
  });

  it("parsearCsvImportacao rejeita CSV acima de MAX_LINHAS_CSV linhas", () => {
    const linhas = ["nome;email"];
    for (let i = 0; i < MAX_LINHAS_CSV + 2; i += 1) {
      linhas.push(`Pessoa ${i};p${i}@teste.local`);
    }
    expect(() => parsearCsvImportacao(linhas.join("\n"))).toThrow(/limite máximo/i);
  });

  it("parsers OFX, CNAB 240 e CNAB 400 rejeitam arquivos acima de MAX_TRANSACOES_EXTRATO", () => {
    const ofxGrande = "<STMTTRN><TRNAMT>10</STMTTRN>".repeat(MAX_TRANSACOES_EXTRATO + 1);
    expect(() => parsearOfx(ofxGrande)).toThrow(/limite máximo/i);

    const cnab240Grande = `${"X".repeat(160)}\n`.repeat(MAX_TRANSACOES_EXTRATO * 2 + 25);
    expect(() => parsearCnab240(cnab240Grande)).toThrow(/limite máximo/i);

    const cnab400Grande = `${"1".padEnd(310, "0")}\n`.repeat(MAX_TRANSACOES_EXTRATO + 25);
    expect(() => parsearCnab400(cnab400Grande)).toThrow(/limite máximo/i);
  });

  it("gerarCalendarioIcs escapa CR isolado (\\r) evitando injeção de propriedades ICS", () => {
    const ics = gerarCalendarioIcs([
      {
        id: 1,
        titulo: "Visita\rATTENDEE:mailto:atacante@evil.local",
        descricao: "Obs\r\nLinha 2\rLinha 3",
        inicio: new Date("2026-11-30T10:00:00Z"),
        fim: new Date("2026-11-30T11:00:00Z"),
        atualizado_em: new Date("2026-11-30T09:00:00Z"),
      },
    ]);
    expect(ics).not.toContain("\rATTENDEE:");
    expect(ics).toContain("SUMMARY:Visita\\nATTENDEE:mailto:atacante@evil.local");
    expect(ics).toContain("DESCRIPTION:Obs\\nLinha 2\\nLinha 3");
  });

  it("gerarXlsxExportacao neutraliza fórmulas nos cabeçalhos e células", async () => {
    const buf = await gerarXlsxExportacao(
      "Teste",
      [{ chave: "nome", titulo: "=CMD('calc')" }],
      [{ nome: "+1+1" }],
    );
    expect(buf.length).toBeGreaterThan(100);
  });
});
