import "reflect-metadata";
import { Body, Controller, Get, Injectable, Module, Post } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { DominioErro } from "@pinciara/shared";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import handlerVercel from "../../api/index.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import { AppModule } from "../../src/app.module.js";
import { RotaPublica } from "../../src/nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../src/shared-kernel/zod-validacao.pipe.js";

const ExemploSchema = z.object({
  nome: z.string().trim().min(2, "Nome obrigatório"),
  idade: z.number().int().positive("Idade deve ser positiva"),
});

@Injectable()
class ExemploDependenciaService {
  obterPrefixo(): string {
    return "ok";
  }
}

@Controller("teste-esqueleto")
class TesteEsqueletoController {
  constructor(private readonly servico: ExemploDependenciaService) {}

  @Get("dominio")
  @RotaPublica()
  lancarDominio(): never {
    throw new DominioErro("REGRA_NEGOCIO", "Cotas não somam 10000");
  }

  @Get("generico")
  @RotaPublica()
  lancarGenerico(): never {
    throw new Error("SELECT * FROM usuarios WHERE senha_hash = 'segredo' falhou");
  }

  @Post("validar")
  @RotaPublica()
  validar(
    @Body(new ZodValidationPipe(ExemploSchema)) corpo: z.infer<typeof ExemploSchema>,
  ): z.infer<typeof ExemploSchema> & { di: string } {
    return { ...corpo, di: this.servico.obterPrefixo() };
  }
}

@Module({
  imports: [AppModule],
  providers: [ExemploDependenciaService],
  controllers: [TesteEsqueletoController],
})
class TesteAppModule {}

describe("Esqueleto da API NestJS", () => {
  it("responde GET /api/v1/health = 200 sem campo de versão (incluindo handler da Vercel)", async () => {
    const res = await request(handlerVercel).get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    // teste unitário roda com ou sem DATABASE_URL
    expect(["ok", "nao_configurado"]).toContain(res.body.banco);
    expect(res.body).not.toHaveProperty("versao");
    expect(res.headers["x-correlation-id"]).toBeTruthy();
  });

  it("mapeia DominioErro, esconde stack/SQL em erro genérico e retorna campos no erro de validação Zod", async () => {
    const modulo = await Test.createTestingModule({
      imports: [TesteAppModule],
    }).compile();

    const app = modulo.createNestApplication();
    configurarAplicacaoNest(app);
    await app.init();

    try {
      const servidor = app.getHttpServer();

      const resDominio = await request(servidor).get("/api/v1/teste-esqueleto/dominio");
      expect(resDominio.status).toBe(422);
      expect(resDominio.body.erro.codigo).toBe("REGRA_NEGOCIO");
      expect(resDominio.body.erro.mensagem).toBe("Cotas não somam 10000");
      expect(resDominio.body.erro.correlacao).toBeTruthy();

      const resGenerico = await request(servidor).get("/api/v1/teste-esqueleto/generico");
      expect(resGenerico.status).toBe(500);
      expect(resGenerico.body.erro.codigo).toBe("ERRO_INTERNO");
      expect(resGenerico.body.erro.correlacao).toBeTruthy();
      const textoResposta = JSON.stringify(resGenerico.body);
      expect(textoResposta).not.toContain("SELECT");
      expect(textoResposta).not.toContain("usuarios");
      expect(textoResposta).not.toContain("senha_hash");
      expect(textoResposta).not.toContain("esqueleto.test");

      const resValidacao = await request(servidor)
        .post("/api/v1/teste-esqueleto/validar")
        .send({ nome: "", idade: -5 });
      expect(resValidacao.status).toBe(400);
      expect(resValidacao.body.erro.codigo).toBe("VALIDACAO");
      expect(resValidacao.body.erro.campos).toMatchObject({
        nome: expect.any(String),
        idade: expect.any(String),
      });

      const resOk = await request(servidor)
        .post("/api/v1/teste-esqueleto/validar")
        .send({ nome: "Maria", idade: 30 });
      expect(resOk.status).toBe(201);
      expect(resOk.body).toEqual({ nome: "Maria", idade: 30, di: "ok" });
    } finally {
      await app.close();
    }
  });
});
