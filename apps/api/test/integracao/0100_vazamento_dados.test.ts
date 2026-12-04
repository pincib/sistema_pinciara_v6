import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import { AppModule } from "../../src/app.module.js";
import { verificarContratoRotasApp } from "../../src/nucleo/modulos.registry.js";
import { criarPrimeiroGestor } from "../../src/nucleo/usuarios/criar-gestor.js";
import { criarBanco, fecharPool, obterUrlBancoTeste } from "../../src/shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../src/shared-kernel/banco.module.js";
import { hashSenha } from "../../src/shared-kernel/senha.js";

function carregarEnvRaiz(): void {
  const caminhoEnv = resolve(process.cwd(), "../../.env");
  const caminhoEnvAtual = resolve(process.cwd(), ".env");
  const alvo = existsSync(caminhoEnv) ? caminhoEnv : caminhoEnvAtual;
  if (existsSync(alvo) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(alvo);
  }
}

carregarEnvRaiz();

// Chaves que nunca podem aparecer em JSON enviado ao cliente.
const CHAVES_PROIBIDAS =
  /^(senha_?hash|token_?hash|password|stack|sql|segredo|secret|csrf_?secret)$/i;
// Valores que denunciam hash de senha, SQL, stack trace, string de conexão ou chave privada.
const VALORES_PROIBIDOS =
  /\$argon2|\$2[aby]\$|postgres(ql)?:\/\/|\bat .+\(.+:\d+:\d+\)|\bSELECT\b.+\bFROM\b|\bINSERT INTO\b|PRIVATE KEY/i;
const CPF_CRU = /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/;
// hash encadeado de auditoria/razão é integridade, não segredo, e só o gestor lê.
const ROTAS_COM_HASH_LEGITIMO = /\/(auditoria|razao)(\/|$|\?)/;

function varrer(valor: unknown, caminho: string, achados: string[]): void {
  if (valor === null || valor === undefined) {
    return;
  }
  if (typeof valor === "string") {
    if (VALORES_PROIBIDOS.test(valor)) {
      achados.push(`${caminho}: valor suspeito`);
    }
    return;
  }
  if (Array.isArray(valor)) {
    for (const [i, item] of valor.entries()) {
      varrer(item, `${caminho}[${i}]`, achados);
    }
    return;
  }
  if (typeof valor === "object") {
    for (const [chave, item] of Object.entries(valor as Record<string, unknown>)) {
      if (CHAVES_PROIBIDAS.test(chave)) {
        achados.push(`${caminho}.${chave}: chave proibida`);
      }
      varrer(item, `${caminho}.${chave}`, achados);
    }
  }
}

describe("0100 — nenhum dado sensível vaza da API para o frontend", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());
  let app: INestApplication;
  let rotasGet: string[] = [];
  let agGestor: ReturnType<typeof request.agent>;
  let agLimitado: ReturnType<typeof request.agent>;
  let csrfGestor = "";

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
    await criarPrimeiroGestor(db, {
      nome: "Gestor Vazamento",
      email: "gestor@vazamento.local",
      senha: "SenhaGestor!2026",
    });
    await db
      .insertInto("usuarios")
      .values({
        nome: "Comercial Vazamento",
        email: "comercial@vazamento.local",
        telefone: null,
        perfil: "administrativo",
        senha_hash: await hashSenha("SenhaCom!2026"),
        ativo: true,
        trocar_senha: false,
        cor_tema: null,
        deletado_em: null,
      })
      .execute();

    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(BANCO_KYSELY)
      .useValue(db)
      .compile();
    app = modulo.createNestApplication();
    configurarAplicacaoNest(app);
    await app.init();
    rotasGet = verificarContratoRotasApp(modulo)
      .filter((r) => r.metodo === "GET")
      .map((r) => r.caminho);

    const srv = app.getHttpServer();
    agGestor = request.agent(srv);
    const l1 = await agGestor
      .post("/api/v1/auth/login")
      .send({ email: "gestor@vazamento.local", senha: "SenhaGestor!2026" });
    csrfGestor = l1.body.csrf as string;
    agLimitado = request.agent(srv);
    await agLimitado
      .post("/api/v1/auth/login")
      .send({ email: "comercial@vazamento.local", senha: "SenhaCom!2026" });

    // Dado sensível semeado: pessoa com CPF, RG, PIX e conta bancária.
    await agGestor
      .post("/api/v1/pessoas")
      .set("X-CSRF-Token", csrfGestor)
      .send({
        tipo_pessoa: "PF",
        nome: "Proprietario Teste",
        cpf_cnpj: "529.982.247-25",
        rg: "12.345.678-9",
        telefone: "(21) 99988-7766",
        email: "prop.sensivel@vazamento.local",
        papel_principal: "proprietario",
        dados_proprietario: {
          pix_chave: "chave-pix-ultra-secreta@banco.local",
          banco: "341",
          agencia: "0123",
          conta: "98765-4",
          dia_repasse: 10,
        },
      });
  });

  afterAll(async () => {
    await app?.close();
    await fecharPool(db, pool);
  });

  function urlDaRota(caminho: string): string {
    const limpo = caminho.startsWith("/") ? caminho : `/${caminho}`;
    return `/api/v1${limpo.replace(/:[A-Za-z_]+/g, "1")}`;
  }

  it("login e sessão devolvem só o usuário público, sem hash, e com cookie HttpOnly", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: "gestor@vazamento.local", senha: "SenhaGestor!2026" });
    expect(res.status).toBe(200);
    const achados: string[] = [];
    varrer(res.body, "login", achados);
    expect(achados).toEqual([]);
    expect(JSON.stringify(res.body)).not.toMatch(/senha_?hash|argon2/i);
    const cookie = String(res.headers["set-cookie"]?.[0] ?? "");
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(res.headers["cache-control"]).toMatch(/no-store/);
  });

  for (const perfil of ["gestor", "limitado"] as const) {
    it(`todas as rotas GET (${perfil}) respondem sem chaves/valores sensíveis e com Cache-Control no-store`, async () => {
      const ag = perfil === "gestor" ? agGestor : agLimitado;
      const achados: string[] = [];
      const semNoStore: string[] = [];
      for (const caminho of rotasGet) {
        const url = urlDaRota(caminho);
        const res = await ag.get(url);
        if (res.status >= 500) {
          achados.push(`${url}: status ${res.status}`);
        }
        const ehJson = String(res.headers["content-type"] ?? "").includes("json");
        if (ehJson && !ROTAS_COM_HASH_LEGITIMO.test(url)) {
          varrer(res.body, url, achados);
        }
        if (res.status !== 404 && !/no-store/.test(String(res.headers["cache-control"] ?? ""))) {
          semNoStore.push(url);
        }
      }
      expect(achados).toEqual([]);
      expect(semNoStore).toEqual([]);
    });
  }

  it("perfil sem permissão não recebe CPF/CNPJ cru nas rotas de pessoas", async () => {
    const res = await agLimitado.get("/api/v1/pessoas");
    expect(JSON.stringify(res.body)).not.toMatch(CPF_CRU);
    const busca = await agLimitado.get("/api/v1/busca?q=Proprietario");
    expect(JSON.stringify(busca.body)).not.toMatch(CPF_CRU);
  });

  it("erros devolvem só {erro:{codigo,mensagem,correlacao,...}} sem stack, SQL ou nomes de tabela", async () => {
    const casos = [
      () => agGestor.get("/api/v1/pessoas/99999999"),
      () => agGestor.get("/api/v1/pessoas/abc"),
      () =>
        agGestor
          .post("/api/v1/pessoas")
          .set("X-CSRF-Token", csrfGestor)
          .send({ tipo_pessoa: "XX" }),
      () =>
        agGestor
          .post("/api/v1/usuarios")
          .set("X-CSRF-Token", csrfGestor)
          .set("Content-Type", "application/json")
          .send("{json quebrado"),
      () =>
        agGestor.post("/api/v1/usuarios").set("X-CSRF-Token", csrfGestor).send({
          nome: "Duplicado",
          email: "gestor@vazamento.local",
          perfil: "comercial",
        }),
      () => request(app.getHttpServer()).get("/api/v1/rota-que-nao-existe"),
    ];
    for (const caso of casos) {
      const res = await caso();
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
      const corpo = JSON.stringify(res.body);
      expect(corpo).not.toMatch(VALORES_PROIBIDOS);
      expect(corpo).not.toMatch(/\b(usuarios|pessoas|sessoes)_[a-z_]*(key|fkey|pkey)\b/i);
      expect(corpo).not.toMatch(/node_modules|\.ts:\d+/);
    }
  });

  it("mass assignment: senha_hash, perfil e ativo no corpo não alteram dados nem voltam na resposta", async () => {
    const hashInjetado = "$argon2id$v=19$m=1,t=1,p=1$injetado";
    const res = await agGestor.post("/api/v1/usuarios").set("X-CSRF-Token", csrfGestor).send({
      nome: "Mass Assignment",
      email: "mass@vazamento.local",
      perfil: "comercial",
      senha_hash: hashInjetado,
      ativo: false,
      trocar_senha: false,
    });
    expect(res.status).toBeLessThan(500);
    const achados: string[] = [];
    varrer(res.body, "usuarios", achados);
    // a senha temporária é entregue uma única vez ao gestor; hash nunca
    expect(achados).toEqual([]);
    const linha = await db
      .selectFrom("usuarios")
      .select(["senha_hash", "ativo", "trocar_senha"])
      .where("email", "=", "mass@vazamento.local")
      .executeTakeFirst();
    if (res.status < 300) {
      expect(linha?.senha_hash).not.toBe(hashInjetado);
      expect(linha?.ativo).toBe(true);
      expect(linha?.trocar_senha).toBe(true);
    }
  });

  it("IDOR/BOLA: perfil limitado não lê usuários nem perfis do gestor", async () => {
    for (const url of ["/api/v1/usuarios", "/api/v1/usuarios/1", "/api/v1/auditoria"]) {
      const res = await agLimitado.get(url);
      expect(
        [401, 403, 404],
        `${url} -> ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`,
      ).toContain(res.status);
      expect(JSON.stringify(res.body)).not.toMatch(/gestor@vazamento\.local/);
    }
  });

  it("sem sessão nenhuma rota GET protegida devolve dados", async () => {
    const anon = request.agent(app.getHttpServer());
    const vazou: string[] = [];
    for (const caminho of rotasGet) {
      if (/health/.test(caminho)) {
        continue;
      }
      const res = await anon.get(urlDaRota(caminho));
      if (res.status < 400) {
        vazou.push(`${caminho}: ${res.status}`);
      }
    }
    // rotas públicas legítimas (ex.: feed de agenda por token) aparecem aqui e devem ser revisadas
    expect(vazou).toEqual([]);
  });

  it("BFLA: perfil comercial não acessa nucleo/usuarios/perfis/auditoria/integracoes e não pode se promover a gestor", async () => {
    const srv = app.getHttpServer();
    const criado = await agGestor.post("/api/v1/usuarios").set("X-CSRF-Token", csrfGestor).send({
      nome: "Corretor Comercial Real",
      email: "comercial.real@vazamento.local",
      perfil: "comercial",
    });
    expect(criado.status).toBe(201);
    const idComercial = criado.body.usuario.id as number;
    const senhaTemp = criado.body.senhaTemporaria as string;

    const agCom = request.agent(srv);
    const lCom = await agCom
      .post("/api/v1/auth/login")
      .send({ email: "comercial.real@vazamento.local", senha: senhaTemp });
    expect(lCom.status).toBe(200);
    const troca = await agCom
      .post("/api/v1/auth/trocar-senha")
      .set("X-CSRF-Token", lCom.body.csrf)
      .send({ senhaAtual: senhaTemp, senhaNova: "SenhaComReal!2026" });
    expect(troca.status).toBe(200);
    // Troca de senha rotaciona CSRF e cookie de sessão
    expect(troca.body.csrf).toBeTruthy();
    expect(troca.body.csrf).not.toBe(lCom.body.csrf);
    const csrfCom = troca.body.csrf as string;

    // Tentativa de auto-escalação para gestor -> 403
    expect(
      (
        await agCom
          .patch(`/api/v1/usuarios/${idComercial}`)
          .set("X-CSRF-Token", csrfCom)
          .send({ perfil: "gestor" })
      ).status,
    ).toBe(403);
    expect((await agCom.get("/api/v1/usuarios")).status).toBe(403);
    expect((await agCom.get("/api/v1/perfis/matriz")).status).toBe(403);
    expect((await agCom.get("/api/v1/auditoria")).status).toBe(403);
    expect((await agCom.get("/api/v1/integracoes")).status).toBe(403);
    expect(
      (await agCom.post("/api/v1/modulos/comercial/desativar").set("X-CSRF-Token", csrfCom)).status,
    ).toBe(403);
    expect(
      (
        await agCom
          .post("/api/v1/lixeira/esvaziar")
          .set("X-CSRF-Token", csrfCom)
          .send({ confirmarContagem: 0 })
      ).status,
    ).toBe(403);

    // Comercial não vê dados bancários/PIX em GET /pessoas nem em GET /pessoas/:id
    const listaCom = await agCom.get("/api/v1/pessoas");
    expect(listaCom.status).toBe(200);
    expect(JSON.stringify(listaCom.body)).not.toContain("52998224725");
    expect(JSON.stringify(listaCom.body)).not.toContain("chave-pix-ultra-secreta");
    expect(JSON.stringify(listaCom.body)).not.toContain("98765-4");

    const pessoaId = listaCom.body.dados[0].id as number;
    const fichaCom = await agCom.get(`/api/v1/pessoas/${pessoaId}`);
    expect(fichaCom.status).toBe(200);
    expect(fichaCom.body.dados_proprietario).toBeUndefined();
    expect(JSON.stringify(fichaCom.body)).not.toContain("chave-pix-ultra-secreta");

    // Gestor vê ficha completa em /pessoas/:id, mas listagem /pessoas e linha-do-tempo minimizam PII
    const listaGestor = await agGestor.get("/api/v1/pessoas");
    expect(listaGestor.status).toBe(200);
    expect(JSON.stringify(listaGestor.body)).not.toContain("52998224725");
    expect(JSON.stringify(listaGestor.body)).not.toContain("chave-pix-ultra-secreta");
    expect(listaGestor.body.dados[0].cpf_cnpj).toBe("***.***.247-**");

    const fichaGestor = await agGestor.get(`/api/v1/pessoas/${pessoaId}`);
    expect(fichaGestor.status).toBe(200);
    expect(fichaGestor.body.dados_proprietario?.pix_chave).toBe(
      "chave-pix-ultra-secreta@banco.local",
    );

    const timeline = await agGestor.get(`/api/v1/pessoas/${pessoaId}/linha-do-tempo`);
    expect(timeline.status).toBe(200);
    expect(JSON.stringify(timeline.body)).not.toContain("52998224725");
    expect(JSON.stringify(timeline.body)).not.toContain("chave-pix-ultra-secreta");
    expect(JSON.stringify(timeline.body)).not.toContain("12.345.678-9");

    // Auditoria no banco não gravou PII/dados bancários em texto claro da pessoa
    const auditPessoa = await agGestor.get("/api/v1/auditoria?entidade=pessoa");
    expect(auditPessoa.status).toBe(200);
    expect(JSON.stringify(auditPessoa.body)).not.toContain("52998224725");
    expect(JSON.stringify(auditPessoa.body)).not.toContain("chave-pix-ultra-secreta");
    expect(JSON.stringify(auditPessoa.body)).not.toContain("12.345.678-9");

    // Comercial não consegue listar/restaurar/apagar anexo de módulo financeiro/contrato na lixeira
    const anexoContrato = await db
      .insertInto("anexos")
      .values({
        entidade_tipo: "contrato",
        entidade_id: 999,
        categoria: "documento",
        nome_original: "contrato-sigiloso.pdf",
        mime: "application/pdf",
        tamanho_bytes: 123,
        sha256: "abc",
        drive_file_id: "mem:contrato-sigiloso",
        status: "disponivel",
        criado_por: 1,
        deletado_em: new Date(),
      })
      .returning("id")
      .executeTakeFirstOrThrow();

    const lixeiraCom = await agCom.get("/api/v1/lixeira?entidade=anexo");
    expect(lixeiraCom.status).toBe(200);
    expect(JSON.stringify(lixeiraCom.body)).not.toContain("contrato-sigiloso.pdf");
    expect(
      (
        await agCom
          .post(`/api/v1/lixeira/anexo/${anexoContrato.id}/restaurar`)
          .set("X-CSRF-Token", csrfCom)
      ).status,
    ).toBeGreaterThanOrEqual(403);
    expect(
      (await agCom.delete(`/api/v1/lixeira/anexo/${anexoContrato.id}`).set("X-CSRF-Token", csrfCom))
        .status,
    ).toBeGreaterThanOrEqual(403);

    // Alteração de perfil revoga sessões ativas imediatamente
    const rebaixar = await agGestor
      .patch(`/api/v1/usuarios/${idComercial}`)
      .set("X-CSRF-Token", csrfGestor)
      .send({ perfil: "administrativo" });
    expect(rebaixar.status).toBe(200);
    expect((await agCom.get("/api/v1/auth/sessao")).status).toBe(401);

    // LGPD: anonimização limpa PII e dados bancários preservando o código
    expect(
      (
        await agGestor
          .post(`/api/v1/pessoas/${pessoaId}/anonimizar`)
          .set("X-CSRF-Token", csrfGestor)
      ).status,
    ).toBe(200);
    const fichaAnon = await agGestor.get(`/api/v1/pessoas/${pessoaId}`);
    expect(fichaAnon.body.cpf_cnpj).toBeNull();
    expect(fichaAnon.body.rg).toBeNull();
    expect(fichaAnon.body.email).toBeNull();
    expect(fichaAnon.body.dados_proprietario?.pix_chave).toBeNull();
    expect(fichaAnon.body.codigo).toMatch(/^PO/);
  });

  it("rejeita payload JSON acima de 256 KB em rota comum com HTTP 413 (não 500)", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: "a@b.com", senha: "x".repeat(300 * 1024) });
    expect(res.status).toBe(413);
    expect(res.body.erro?.codigo).toBe("VALIDACAO");
  });

  it("SEG-01: perfil comercial não lê nem altera dados bancários/financeiros em mutações de pessoas; gestor mantém acesso total", async () => {
    const srv = app.getHttpServer();

    // Garante cadastros.ler e cadastros.escrever para o perfil comercial
    const grantRes = await agGestor
      .put("/api/v1/perfis/matriz")
      .set("X-CSRF-Token", csrfGestor)
      .send({
        itens: [
          { perfil: "comercial", modulo: "cadastros", acao: "ler", permitido: true },
          { perfil: "comercial", modulo: "cadastros", acao: "escrever", permitido: true },
        ],
      });
    expect(grantRes.status).toBe(200);

    // Cria usuário comercial dedicado para testar mutações
    const usrRes = await agGestor.post("/api/v1/usuarios").set("X-CSRF-Token", csrfGestor).send({
      nome: "Comercial Mutacoes SEG01",
      email: "comercial.seg01@vazamento.local",
      perfil: "comercial",
    });
    expect(usrRes.status).toBe(201);
    const senhaTemp = usrRes.body.senhaTemporaria as string;

    const agCom = request.agent(srv);
    const loginCom = await agCom
      .post("/api/v1/auth/login")
      .send({ email: "comercial.seg01@vazamento.local", senha: senhaTemp });
    expect(loginCom.status).toBe(200);
    const trocaCom = await agCom
      .post("/api/v1/auth/trocar-senha")
      .set("X-CSRF-Token", loginCom.body.csrf)
      .send({ senhaAtual: senhaTemp, senhaNova: "SenhaSeg01!2026" });
    expect(trocaCom.status).toBe(200);
    const csrfCom = trocaCom.body.csrf as string;

    // Semeia imóvel de referência e portal para papel inquilino
    const portal = await db
      .selectFrom("listas_sistema")
      .select("id")
      .where("lista", "=", "portais_origem")
      .executeTakeFirstOrThrow();

    const donoImovelRes = await agGestor
      .post("/api/v1/pessoas")
      .set("X-CSRF-Token", csrfGestor)
      .send({
        tipo_pessoa: "PF",
        nome: "Dono Imovel Ref SEG01",
        cpf_cnpj: "11144477735",
        telefone: "(21) 99911-0001",
        papel_principal: "proprietario",
      });
    expect(donoImovelRes.status).toBe(201);

    const imovelRes = await agGestor
      .post("/api/v1/imoveis")
      .set("X-CSRF-Token", csrfGestor)
      .send({
        tipo_imovel: "apartamento",
        logradouro: "Rua Seguranca SEG01",
        numero: "10",
        cidade: "Niterói",
        estado: "RJ",
        cep: "24220000",
        pretensao: "locacao",
        finalidade: "residencial",
        local_chaves: "Imobiliária",
        proprietarios: [{ pessoa_id: donoImovelRes.body.id, cota_pb: 10000 }],
      });
    expect(imovelRes.status).toBe(201);
    const imovelRefId = imovelRes.body.id as number;

    // Semeia pessoa completa com dados bancários de proprietário, fiador e renda de inquilino (pendente=true para testar /concluir)
    const pessoaRes = await agGestor
      .post("/api/v1/pessoas")
      .set("X-CSRF-Token", csrfGestor)
      .send({
        tipo_pessoa: "PF",
        nome: "Pessoa Sensivel SEG01",
        cpf_cnpj: "39053344705",
        telefone: "(21) 98877-6655",
        email: "sensivel.seg01@vazamento.local",
        papel_principal: "proprietario",
        papeis: ["proprietario", "fiador", "inquilino"],
        pendente: true,
        dados_proprietario: {
          pix_chave: "pix-sigiloso-seg01@banco.local",
          banco: "341",
          agencia: "4321",
          conta: "55443-2",
          dia_repasse: 15,
        },
        dados_fiador: {
          renda_centavos: "1500000",
          patrimonio_centavos: "90000000",
        },
        dados_inquilino: {
          imovel_referencia_id: imovelRefId,
          portal_origem_id: portal.id,
          renda_centavos: "750000",
          garantia_observacao: "Seguro fiança",
        },
      });
    expect(pessoaRes.status).toBe(201);
    const pessoaId = pessoaRes.body.id as number;
    let versaoAtual = pessoaRes.body.versao as number;

    const assertSemVazamento = (corpo: Record<string, unknown>) => {
      expect(corpo.dados_proprietario).toBeUndefined();
      expect(corpo.dados_fiador).toBeUndefined();
      const inq = corpo.dados_inquilino as { renda_centavos?: unknown } | undefined;
      expect(inq?.renda_centavos).toBeNull();
      const texto = JSON.stringify(corpo);
      expect(texto).not.toContain("pix-sigiloso-seg01@banco.local");
      expect(texto).not.toContain("55443-2");
      expect(texto).not.toContain("4321");
      expect(texto).not.toContain("1500000");
      expect(texto).not.toContain("90000000");
      expect(texto).not.toContain("750000");
    };

    // 1. PATCH benigno por comercial (observacoes + no-op) NÃO vaza dados bancários/financeiros
    const patchBenigno = await agCom
      .patch(`/api/v1/pessoas/${pessoaId}`)
      .set("X-CSRF-Token", csrfCom)
      .send({ versao: versaoAtual, observacoes: "Contato atualizado pelo comercial" });
    expect(patchBenigno.status).toBe(200);
    assertSemVazamento(patchBenigno.body);
    versaoAtual = patchBenigno.body.versao as number;

    const patchNoOp = await agCom
      .patch(`/api/v1/pessoas/${pessoaId}`)
      .set("X-CSRF-Token", csrfCom)
      .send({ versao: versaoAtual });
    expect(patchNoOp.status).toBe(200);
    assertSemVazamento(patchNoOp.body);
    versaoAtual = patchNoOp.body.versao as number;

    // 2. PATCH por comercial tentando alterar ou zerar dados_proprietario, dados_fiador ou renda_centavos -> 403 SEM_PERMISSAO
    const tentativasPatch = [
      {
        versao: versaoAtual,
        dados_proprietario: { pix_chave: "pix-atacante@evil.local", banco: "001" },
      },
      {
        versao: versaoAtual,
        dados_proprietario: { pix_chave: null },
      },
      {
        versao: versaoAtual,
        dados_fiador: { renda_centavos: "1", patrimonio_centavos: "2" },
      },
      {
        versao: versaoAtual,
        dados_inquilino: {
          imovel_referencia_id: imovelRefId,
          portal_origem_id: portal.id,
          renda_centavos: "1",
        },
      },
      {
        versao: versaoAtual,
        dados_inquilino: {
          imovel_referencia_id: imovelRefId,
          portal_origem_id: portal.id,
          renda_centavos: null,
        },
      },
    ];
    for (const payload of tentativasPatch) {
      const res = await agCom
        .patch(`/api/v1/pessoas/${pessoaId}`)
        .set("X-CSRF-Token", csrfCom)
        .send(payload);
      expect(res.status, `payload=${JSON.stringify(payload)}`).toBe(403);
      expect(res.body.erro?.codigo).toBe("SEM_PERMISSAO");
    }

    // 3. POST /papeis, DELETE /papeis/:papel e POST /concluir aplicam filtro na resposta e bloqueiam escrita sensível
    const addPapelOk = await agCom
      .post(`/api/v1/pessoas/${pessoaId}/papeis`)
      .set("X-CSRF-Token", csrfCom)
      .send({ papel: "prestador", dados_prestador: { servico_prestado: "Pintura" } });
    expect(addPapelOk.status).toBe(200);
    assertSemVazamento(addPapelOk.body);

    const tentativasAddPapel = [
      {
        papel: "proprietario",
        dados_proprietario: { pix_chave: "hack-papel@evil.local" },
      },
      {
        papel: "fiador",
        dados_fiador: { renda_centavos: "999", patrimonio_centavos: "888" },
      },
      {
        papel: "inquilino",
        dados_inquilino: {
          imovel_referencia_id: imovelRefId,
          portal_origem_id: portal.id,
          renda_centavos: "999",
        },
      },
    ];
    for (const payload of tentativasAddPapel) {
      const res = await agCom
        .post(`/api/v1/pessoas/${pessoaId}/papeis`)
        .set("X-CSRF-Token", csrfCom)
        .send(payload);
      expect(res.status, `addPapel=${JSON.stringify(payload)}`).toBe(403);
      expect(res.body.erro?.codigo).toBe("SEM_PERMISSAO");
    }

    const delPapelOk = await agCom
      .delete(`/api/v1/pessoas/${pessoaId}/papeis/prestador`)
      .set("X-CSRF-Token", csrfCom);
    expect(delPapelOk.status).toBe(200);
    assertSemVazamento(delPapelOk.body);

    const concluir1 = await agCom
      .post(`/api/v1/pessoas/${pessoaId}/concluir`)
      .set("X-CSRF-Token", csrfCom)
      .send({ versao: delPapelOk.body.versao });
    expect(concluir1.status).toBe(200);
    expect(concluir1.body.pendente).toBe(false);
    assertSemVazamento(concluir1.body);

    // Segunda chamada de /concluir (caminho !atual.pendente) também não vaza
    const concluir2 = await agCom
      .post(`/api/v1/pessoas/${pessoaId}/concluir`)
      .set("X-CSRF-Token", csrfCom)
      .send({ versao: concluir1.body.versao });
    expect(concluir2.status).toBe(200);
    assertSemVazamento(concluir2.body);

    // POST /pessoas como comercial: rejeita dados bancários/fiador/renda, permite criação básica sem dados bancários
    const criarSensivel = await agCom
      .post("/api/v1/pessoas")
      .set("X-CSRF-Token", csrfCom)
      .send({
        tipo_pessoa: "PF",
        nome: "Prop Bloqueado Com",
        cpf_cnpj: "98765432100",
        telefone: "(21) 99999-1234",
        papel_principal: "proprietario",
        dados_proprietario: { pix_chave: "nao-pode@banco.local" },
      });
    expect(criarSensivel.status).toBe(403);
    expect(criarSensivel.body.erro?.codigo).toBe("SEM_PERMISSAO");

    const criarBasicoOk = await agCom
      .post("/api/v1/pessoas")
      .set("X-CSRF-Token", csrfCom)
      .send({
        tipo_pessoa: "PF",
        nome: "Prop Basico Com",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-4321",
        papel_principal: "proprietario",
        dados_proprietario: { pix_chave: null },
      });
    expect(criarBasicoOk.status).toBe(201);
    expect(criarBasicoOk.body.dados_proprietario).toBeUndefined();

    // 4. Confirma via gestor que todos os dados bancários/financeiros originais permanecem intactos no banco
    const fichaIntacta = await agGestor.get(`/api/v1/pessoas/${pessoaId}`);
    expect(fichaIntacta.status).toBe(200);
    expect(fichaIntacta.body.dados_proprietario).toEqual({
      pix_chave: "pix-sigiloso-seg01@banco.local",
      banco: "341",
      agencia: "4321",
      conta: "55443-2",
      dia_repasse: 15,
    });
    expect(fichaIntacta.body.dados_fiador).toEqual({
      renda_centavos: "1500000",
      patrimonio_centavos: "90000000",
    });
    expect(fichaIntacta.body.dados_inquilino?.renda_centavos).toBe("750000");

    // 5. Perfil gestor continua atualizando esses campos normalmente
    const patchGestor = await agGestor
      .patch(`/api/v1/pessoas/${pessoaId}`)
      .set("X-CSRF-Token", csrfGestor)
      .send({
        versao: fichaIntacta.body.versao,
        dados_proprietario: { pix_chave: "pix-novo-gestor@banco.local", dia_repasse: 20 },
        dados_fiador: { renda_centavos: "2000000" },
        dados_inquilino: {
          imovel_referencia_id: imovelRefId,
          portal_origem_id: portal.id,
          renda_centavos: "900000",
        },
      });
    expect(patchGestor.status).toBe(200);
    expect(patchGestor.body.dados_proprietario?.pix_chave).toBe("pix-novo-gestor@banco.local");
    expect(patchGestor.body.dados_proprietario?.dia_repasse).toBe(20);
    expect(patchGestor.body.dados_fiador?.renda_centavos).toBe("2000000");
    expect(patchGestor.body.dados_inquilino?.renda_centavos).toBe("900000");
  });
});
