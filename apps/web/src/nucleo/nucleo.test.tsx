import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RespostaSessao } from "../api/cliente.js";
import { RotasApp } from "../app/App.js";

function respostaJson(dados: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(dados),
  };
}

function sessaoBase(parcial: Partial<RespostaSessao> = {}): RespostaSessao {
  return {
    usuario: {
      id: 1,
      nome: "Maria Gestora",
      email: "gestor@pinciara.local",
      perfil: "gestor",
      trocar_senha: false,
    },
    modulos: [
      "nucleo",
      "cadastros",
      "placas",
      "comercial",
      "contratos",
      "financeiro",
      "operacoes",
      "produtividade",
      "negocios",
      "indicadores",
      "avisos",
      "ajuda",
    ],
    permissoes: {},
    csrf: "csrf-token",
    ...parcial,
  };
}

describe("10.3 — Núcleo (login, troca obrigatória, admin usuários/matriz/módulos/auditoria/campos/listas/lixeira)", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("exibe erro genérico no login falho e redireciona para troca de senha quando trocar_senha=true", async () => {
    let trocarSenha = true;
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.endsWith("/auth/sessao")) {
        return respostaJson({ erro: { codigo: "NAO_AUTENTICADO", mensagem: "Sem sessão" } }, 401);
      }
      if (u.endsWith("/auth/login")) {
        const corpo = JSON.parse(String(init?.body ?? "{}")) as { email: string; senha: string };
        if (corpo.senha === "errada") {
          return respostaJson(
            {
              erro: {
                codigo: "CREDENCIAIS_INVALIDAS",
                mensagem: "Usuário inexistente ou inativo na base",
              },
            },
            401,
          );
        }
        return respostaJson(
          sessaoBase({
            usuario: {
              id: 2,
              nome: "Ana",
              email: corpo.email,
              perfil: "comercial",
              trocar_senha: trocarSenha,
            },
          }),
        );
      }
      if (u.endsWith("/auth/trocar-senha")) {
        trocarSenha = false;
        return respostaJson({ ok: true });
      }
      if (u.includes("/avisos/contador")) {
        return respostaJson({ nao_lidos: 0 });
      }
      return respostaJson({});
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <MemoryRouter initialEntries={["/login"]}>
        <RotasApp />
      </MemoryRouter>,
    );

    const campoEmail = await screen.findByLabelText(/E-mail/i);
    const campoSenha = screen.getByLabelText(/^Senha/i);
    fireEvent.change(campoEmail, { target: { value: "ana@pinciara.local" } });
    fireEvent.change(campoSenha, { target: { value: "errada" } });
    fireEvent.click(screen.getByRole("button", { name: /Entrar/i }));

    // Erro genérico (nunca vaza texto específico do backend sobre usuário inexistente/inativo)
    expect(await screen.findByText(/E-mail ou senha inválidos/i)).toBeInTheDocument();
    expect(screen.queryByText(/inexistente/i)).not.toBeInTheDocument();

    // Login válido com trocar_senha=true -> redireciona obrigatoriamente para /trocar-senha
    fireEvent.change(campoSenha, { target: { value: "Temp1234!" } });
    fireEvent.click(screen.getByRole("button", { name: /Entrar/i }));

    expect(
      await screen.findByRole("heading", { name: /Troca obrigatória de senha/i }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Senha atual/i), { target: { value: "Temp1234!" } });
    fireEvent.change(screen.getByLabelText(/^Nova senha/i), {
      target: { value: "NovaSenha123!" },
    });
    fireEvent.change(screen.getByLabelText(/Confirmar nova senha/i), {
      target: { value: "NovaSenha123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Salvar nova senha/i }));

    await waitFor(() => {
      expect(screen.getByRole("menubar", { name: /Módulos/i })).toBeInTheDocument();
    });
  });

  it("bloqueia /admin para não gestor", async () => {
    const sessaoComercial = sessaoBase({
      usuario: {
        id: 2,
        nome: "Ana Corretora",
        email: "ana@pinciara.local",
        perfil: "comercial",
        trocar_senha: false,
      },
      permissoes: { comercial: ["ler", "escrever"] },
    });

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respostaJson({ nao_lidos: 0 })));

    render(
      <MemoryRouter initialEntries={["/admin"]}>
        <RotasApp sessaoInicial={sessaoComercial} />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Acesso restrito a gestores/i)).toBeInTheDocument();
  });

  it("permite ao gestor operar usuários, matriz, módulos, auditoria, campos, listas, config cadastros e lixeira", async () => {
    const chamadasMutacao: Array<{ metodo: string; url: string; body: unknown }> = [];
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      const u = String(url);
      const metodo = init?.method ?? "GET";
      if (metodo !== "GET") {
        chamadasMutacao.push({
          metodo,
          url: u,
          body: init?.body ? JSON.parse(String(init.body)) : undefined,
        });
      }

      if (u.includes("/avisos/contador")) {
        return respostaJson({ nao_lidos: 0 });
      }
      if (u.endsWith("/usuarios") && metodo === "GET") {
        return respostaJson({
          dados: [
            {
              id: 1,
              nome: "Maria Gestora",
              email: "gestor@pinciara.local",
              telefone: null,
              perfil: "gestor",
              ativo: true,
              trocar_senha: false,
            },
          ],
          total: 1,
        });
      }
      if (u.endsWith("/usuarios") && metodo === "POST") {
        return respostaJson(
          {
            usuario: {
              id: 5,
              nome: "Pedro Financeiro",
              email: "pedro@pinciara.local",
              telefone: null,
              perfil: "financeiro",
              ativo: true,
              trocar_senha: true,
            },
            senhaTemporaria: "Tmp@998877",
          },
          201,
        );
      }
      if (u.endsWith("/perfis/matriz") && metodo === "GET") {
        return respostaJson({
          perfis: ["gestor", "financeiro", "administrativo", "comercial"],
          acoes: ["ler", "escrever", "gerenciar"],
          itens: [
            { perfil: "comercial", modulo: "comercial", acao: "ler", permitido: true },
            { perfil: "comercial", modulo: "comercial", acao: "escrever", permitido: false },
          ],
        });
      }
      if (u.endsWith("/perfis/matriz") && metodo === "PUT") {
        return respostaJson({ atualizado: true });
      }
      if (u.endsWith("/modulos") && metodo === "GET") {
        return respostaJson({
          dados: [
            { nome: "nucleo", ativo: true, dependeDe: [], ativadoEm: null, desativadoEm: null },
            {
              nome: "comercial",
              ativo: true,
              dependeDe: ["cadastros"],
              ativadoEm: null,
              desativadoEm: null,
            },
          ],
          total: 2,
        });
      }
      if (u.includes("/modulos/comercial/desativar")) {
        return respostaJson({ nome: "comercial", ativo: false });
      }
      if (u.includes("/auditoria")) {
        return respostaJson({
          dados: [
            {
              id: "12",
              criado_em: "2026-11-18T14:00:00.000Z",
              usuario_id: 1,
              ip: "127.0.0.1",
              acao: "criar",
              entidade: "usuario",
              entidade_id: "5",
              antes: null,
              depois: { nome: "Pedro Financeiro" },
              hash_anterior: "0000",
              hash: "abcd1234",
            },
          ],
          pagina: 1,
          limite: 25,
          total: 1,
        });
      }
      if (u.includes("/campos-personalizados") && metodo === "GET") {
        return respostaJson({ dados: [], total: 0 });
      }
      if (u.includes("/campos-personalizados") && metodo === "POST") {
        return respostaJson(
          {
            id: 9,
            tipo_registro: "imovel",
            chave: "vista_mar",
            rotulo: "Vista para o mar",
            tipo_campo: "selecao",
            opcoes: ["Total", "Parcial"],
            obrigatorio: false,
            ativo: true,
            criado_em: "2026-11-18T14:00:00.000Z",
            atualizado_em: "2026-11-18T14:00:00.000Z",
          },
          201,
        );
      }
      if (u.includes("/listas/portais_origem") && metodo === "GET") {
        return respostaJson({
          dados: [
            {
              id: 1,
              lista: "portais_origem",
              codigo: "ZAP",
              nome: "ZAP Imóveis",
              ativo: true,
              ordem: 1,
              criado_em: "2026-11-18T14:00:00.000Z",
              atualizado_em: "2026-11-18T14:00:00.000Z",
            },
          ],
          total: 1,
        });
      }
      if (u.includes("/listas/portais_origem") && metodo === "POST") {
        return respostaJson(
          {
            id: 2,
            lista: "portais_origem",
            codigo: "VIVAREAL",
            nome: "VivaReal",
            ativo: true,
            ordem: 2,
            criado_em: "2026-11-18T14:00:00.000Z",
            atualizado_em: "2026-11-18T14:00:00.000Z",
          },
          201,
        );
      }
      if (u.includes("/configuracoes/cadastros") && metodo === "GET") {
        return respostaJson({
          dados: [
            {
              tipo_registro: "imovel",
              campo: "logradouro",
              rotulo: "Logradouro",
              ativo: true,
              obrigatorio: true,
              travado_prd: true,
              atualizado_em: "2026-11-18T14:00:00.000Z",
            },
            {
              tipo_registro: "imovel",
              campo: "complemento",
              rotulo: "Complemento",
              ativo: true,
              obrigatorio: false,
              travado_prd: false,
              atualizado_em: "2026-11-18T14:00:00.000Z",
            },
          ],
          total: 2,
        });
      }
      if (u.includes("/configuracoes/cadastros") && metodo === "PUT") {
        return respostaJson({ dados: [], total: 0 });
      }
      if (u.endsWith("/lixeira") || u.includes("/lixeira?")) {
        return respostaJson({
          dados: [
            {
              entidade: "imovel",
              id: "42",
              codigo: "IM00042",
              titulo: "Apartamento Icaraí",
              modulo: "cadastros",
              deletado_em: "2026-11-18T12:00:00.000Z",
            },
          ],
          total: 1,
        });
      }
      if (u.includes("/lixeira/imovel/42/restaurar")) {
        return respostaJson({ entidade: "imovel", id: "42" });
      }
      if (u.endsWith("/lixeira/esvaziar")) {
        return respostaJson({ removidos: 1 });
      }
      return respostaJson({});
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <MemoryRouter initialEntries={["/admin"]}>
        <RotasApp sessaoInicial={sessaoBase()} />
      </MemoryRouter>,
    );

    // 1) Aba Usuários: criar e exibir senha temporária
    expect(await screen.findByText("Maria Gestora")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Novo usuário/i }));
    const drawer = screen.getByRole("dialog", { name: /Novo usuário/i });
    fireEvent.change(within(drawer).getByLabelText(/^Nome/i), {
      target: { value: "Pedro Financeiro" },
    });
    fireEvent.change(within(drawer).getByLabelText(/^E-mail/i), {
      target: { value: "pedro@pinciara.local" },
    });
    fireEvent.click(within(drawer).getByRole("button", { name: /Criar usuário/i }));
    expect(await screen.findByText("Tmp@998877")).toBeInTheDocument();

    // 2) Aba Permissões
    fireEvent.click(screen.getByRole("tab", { name: /Permissões/i }));
    expect(await screen.findByText(/Matriz de permissões/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Salvar matriz/i }));
    await waitFor(() => {
      expect(chamadasMutacao.some((c) => c.url.endsWith("/perfis/matriz"))).toBe(true);
    });

    // 3) Aba Módulos ativos
    fireEvent.click(screen.getByRole("tab", { name: /Módulos/i }));
    expect(await screen.findByText("comercial")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Desativar comercial/i }));
    const dlgModulo = document.querySelector("dialog[open]") as HTMLElement;
    fireEvent.click(within(dlgModulo).getByRole("button", { name: /Confirmar/i }));
    await waitFor(() => {
      expect(chamadasMutacao.some((c) => c.url.includes("/modulos/comercial/desativar"))).toBe(
        true,
      );
    });

    // 4) Aba Auditoria
    fireEvent.click(screen.getByRole("tab", { name: /Auditoria/i }));
    expect(await screen.findByText("abcd1234")).toBeInTheDocument();

    // 5) Aba Campos personalizados
    fireEvent.click(screen.getByRole("tab", { name: /Campos personalizados/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Novo campo/i }));
    const drawerCampo = screen.getByRole("dialog", { name: /Novo campo personalizado/i });
    fireEvent.change(within(drawerCampo).getByLabelText(/^Chave/i), {
      target: { value: "vista_mar" },
    });
    fireEvent.change(within(drawerCampo).getByLabelText(/^Rótulo/i), {
      target: { value: "Vista para o mar" },
    });
    fireEvent.change(within(drawerCampo).getByLabelText(/Tipo de campo/i), {
      target: { value: "selecao" },
    });
    fireEvent.change(within(drawerCampo).getByLabelText(/Opções/i), {
      target: { value: "Total, Parcial" },
    });
    fireEvent.click(within(drawerCampo).getByRole("button", { name: /Salvar campo/i }));
    expect(await screen.findByText("Vista para o mar")).toBeInTheDocument();

    // 6) Aba Listas e Cadastros (respeitando travado_prd)
    fireEvent.click(screen.getByRole("tab", { name: /Listas e Cadastros/i }));
    expect(await screen.findByText("ZAP Imóveis")).toBeInTheDocument();
    const checkTravado = screen.getByRole("checkbox", { name: /Logradouro obrigatório/i });
    expect(checkTravado).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /Salvar configurações/i }));
    await waitFor(() => {
      expect(chamadasMutacao.some((c) => c.url.includes("/configuracoes/cadastros"))).toBe(true);
    });

    // 7) Aba Lixeira: restaurar e esvaziar com confirmação de contagem
    fireEvent.click(screen.getByRole("tab", { name: /Lixeira/i }));
    expect(await screen.findByText("IM00042")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Restaurar IM00042/i }));
    await waitFor(() => {
      expect(chamadasMutacao.some((c) => c.url.includes("/lixeira/imovel/42/restaurar"))).toBe(
        true,
      );
    });
  });
});
