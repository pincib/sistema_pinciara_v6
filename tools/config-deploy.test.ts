import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

interface VercelJson {
  buildCommand?: string;
  outputDirectory?: string;
  rewrites?: Array<{ source: string; destination: string }>;
  crons?: Array<{ path: string; schedule: string }>;
  headers?: Array<{
    source: string;
    headers: Array<{ key: string; value: string }>;
  }>;
}

describe("Configuração de deploy e CI", () => {
  it("vercel.json define build do web, rewrite de SPA e API, cron diário e headers CSP seguros", () => {
    const caminho = resolve(process.cwd(), "vercel.json");
    expect(existsSync(caminho)).toBe(true);
    const config = JSON.parse(readFileSync(caminho, "utf8")) as VercelJson;

    expect(config.outputDirectory).toBe("apps/web/dist");
    expect(config.rewrites).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: "/api/(.*)",
          destination: expect.stringMatching(/^(\/api\/index|https:\/\/.*\/api\/\$1)$/),
        }),
        expect.objectContaining({ source: "/((?!api/).*)", destination: "/index.html" }),
      ]),
    );
    expect(config.crons?.length).toBeGreaterThanOrEqual(1);
    for (const cron of config.crons ?? []) {
      expect(cron.path.startsWith("/api/v1/jobs/")).toBe(true);
      expect(cron.schedule.split(" ")).toHaveLength(5);
    }

    const todosHeaders = (config.headers ?? []).flatMap((h) => h.headers);
    const csp = todosHeaders.find((h) => h.key.toLowerCase() === "content-security-policy");
    expect(csp).toBeDefined();
    const diretivas = new Map(
      (csp?.value ?? "")
        .split(";")
        .map((d) => d.trim())
        .filter(Boolean)
        .map((d) => {
          const [nome, ...resto] = d.split(/\s+/);
          return [nome ?? "", resto.join(" ")] as const;
        }),
    );
    expect(diretivas.get("script-src")).toBe("'self'");
    expect(diretivas.get("style-src")).toContain("'unsafe-inline'");
    expect(csp?.value).not.toContain("unsafe-eval");
  });

  it("workflow de CI roda Postgres 16 e pnpm qualidade", () => {
    const caminho = resolve(process.cwd(), ".github/workflows/qualidade.yml");
    expect(existsSync(caminho)).toBe(true);
    const yml = readFileSync(caminho, "utf8");
    expect(yml).toContain("postgres:16");
    expect(yml).toContain("pnpm qualidade");
    expect(yml).toContain("pnpm --filter @pinciara/web build");
  });
});
