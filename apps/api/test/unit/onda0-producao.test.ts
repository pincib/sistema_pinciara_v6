import "reflect-metadata";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { criarArmazenamentoAnexos } from "../../src/anexos/anexos.module.js";
import {
  DriveArmazenamentoDesligado,
  MemoriaArmazenamento,
} from "../../src/anexos/armazenamento.port.js";
import { JobsController } from "../../src/jobs/jobs.controller.js";
import { CHAVE_PERMISSAO_ROTA } from "../../src/nucleo/modulos.registry.js";
import { criarOpcoesPool } from "../../src/shared-kernel/banco.js";

describe("Onda 0 — Bloqueadores de produção", () => {
  it("A-8.5/A-4.1: pg.Pool sem options search_path, com max/timeouts e SSL em produção remota", () => {
    const prodRemoto = criarOpcoesPool("postgresql://u:p@aws-0.pooler.supabase.com:6543/postgres", {
      NODE_ENV: "production",
      VERCEL: "1",
    });
    expect("options" in prodRemoto).toBe(false);
    expect(prodRemoto.max).toBe(3);
    expect(prodRemoto.idleTimeoutMillis).toBe(10_000);
    expect(prodRemoto.connectionTimeoutMillis).toBe(5_000);
    expect(prodRemoto.ssl).toEqual({ rejectUnauthorized: false });

    const local = criarOpcoesPool("postgresql://u:p@localhost:5432/pinciara", {
      NODE_ENV: "production",
      DB_POOL_MAX: "5",
    });
    expect(local.max).toBe(5);
    expect(local.ssl).toBeUndefined();
  });

  it("A-8.2: bloqueia MemoriaArmazenamento em produção", async () => {
    const prod = criarArmazenamentoAnexos({ NODE_ENV: "production" });
    expect(prod).toBeInstanceOf(DriveArmazenamentoDesligado);
    await expect(
      prod.iniciarSessaoUpload({ nomeArquivo: "a.pdf", mime: "application/pdf", tamanhoBytes: 10 }),
    ).rejects.toMatchObject({ codigo: "DESLIGADO" });

    const prodComMemoria = criarArmazenamentoAnexos({
      NODE_ENV: "production",
      ANEXOS_DRIVER: "memoria",
    });
    expect(prodComMemoria).toBeInstanceOf(DriveArmazenamentoDesligado);

    const teste = criarArmazenamentoAnexos({ NODE_ENV: "test" });
    expect(teste).toBeInstanceOf(MemoriaArmazenamento);
  });

  it("A-8.1: GET /jobs/executar-diario exige SomenteCron e executa os jobs ativos", async () => {
    const permissao = Reflect.getMetadata(
      CHAVE_PERMISSAO_ROTA,
      JobsController.prototype.executarDiario,
    );
    expect(permissao).toEqual({ tipo: "cron" });

    const executarJobCron = vi.fn().mockResolvedValue({ processados: 2 });
    const gerarAlertasVencimentoCron = vi.fn().mockResolvedValue({ gerados: 1 });
    const retencaoCron = vi
      .fn()
      .mockResolvedValue({ sessoesRemovidas: 3, lotesImportacaoLimpos: 1 });
    const controller = new JobsController(
      { executarJobCron } as never,
      { gerarAlertasVencimentoCron } as never,
      { executarJobCron: retencaoCron } as never,
    );

    const res = await controller.executarDiario();
    expect(executarJobCron).toHaveBeenCalledTimes(1);
    expect(gerarAlertasVencimentoCron).toHaveBeenCalledTimes(1);
    expect(retencaoCron).toHaveBeenCalledTimes(1);
    expect(res).toEqual({
      ok: true,
      cicloBimestral: { processados: 2 },
      alertasVencimento: { gerados: 1 },
      retencaoLgpd: { sessoesRemovidas: 3, lotesImportacaoLimpos: 1 },
    });
  });

  it("A-8.3: vercel.json permite style-src 'unsafe-inline' mantendo script-src 'self'", () => {
    const vercel = JSON.parse(
      readFileSync(resolve(process.cwd(), "../../vercel.json"), "utf8"),
    ) as {
      headers: Array<{ headers: Array<{ key: string; value: string }> }>;
    };
    const csp = vercel.headers[0]?.headers.find((h) => h.key === "Content-Security-Policy")?.value;
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
  });
});
