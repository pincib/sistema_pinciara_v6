import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { verificarContratoRotasApp } from "./nucleo/modulos.registry.js";
import { FiltroExcecoesGlobal } from "./shared-kernel/filtro-excecoes.js";

const LIMITE_JSON_PADRAO_BYTES = 256 * 1024; // 256 KB para rotas comuns
const ROTAS_PAYLOAD_GRANDE =
  /^\/api\/v1\/(importacoes(\/|$|\?)|conciliacao\/arquivos(\/|$|\?)|tabelas-livres\/\d+\/importacao(\/|$|\?))/;

function resolverTrustProxy(): number {
  const configurado = process.env.TRUST_PROXY_HOPS?.trim();
  if (configurado) {
    const num = Number.parseInt(configurado, 10);
    if (Number.isFinite(num) && num >= 0 && num <= 5) {
      return num;
    }
  }
  // Cloud Run atrás do rewrite da Vercel possui 2 saltos de proxy (Vercel Edge + Google Front End).
  return process.env.K_SERVICE ? 2 : 1;
}

export function configurarAplicacaoNest(app: INestApplication): INestApplication {
  verificarContratoRotasApp(app);
  app.setGlobalPrefix("api/v1");
  app.useGlobalFilters(new FiltroExcecoesGlobal());
  const appComParser = app as unknown as {
    useBodyParser?: (
      tipo: string,
      opcoes: {
        limit: string;
        verify?: (req: { url?: string }, res: unknown, buf: Buffer) => void;
      },
    ) => void;
  };
  appComParser.useBodyParser?.("json", {
    limit: "5mb",
    verify: (req, _res, buf) => {
      const url = req.url ?? "";
      if (buf.length > LIMITE_JSON_PADRAO_BYTES && !ROTAS_PAYLOAD_GRANDE.test(url)) {
        const erro = Object.assign(new Error("Payload excede o limite permitido"), {
          status: 413,
          statusCode: 413,
          type: "entity.too.large",
        });
        throw erro;
      }
    },
  });
  const instanciaHttp = app.getHttpAdapter().getInstance() as {
    disable?: (setting: string) => void;
    set?: (setting: string, val: unknown) => void;
    use?: (
      fn: (
        req: unknown,
        res: { setHeader: (k: string, v: string) => void },
        next: () => void,
      ) => void,
    ) => void;
  };
  instanciaHttp.disable?.("x-powered-by");
  instanciaHttp.set?.("trust proxy", resolverTrustProxy());
  instanciaHttp.use?.((_req, res, next) => {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    // API devolve dados por sessão: nada pode ficar em cache de navegador/proxy.
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    next();
  });
  return app;
}

export async function criarAplicacaoNest(): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule, { logger: false });
  return configurarAplicacaoNest(app);
}
