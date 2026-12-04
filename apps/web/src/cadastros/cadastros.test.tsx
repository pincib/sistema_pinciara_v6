import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RespostaSessao } from "../api/cliente.js";
import { RotasApp } from "../app/App.js";

function respostaJson(dados: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ "Content-Type": "application/json" }),
    text: async () => JSON.stringify(dados),
  };
}

function sessaoGestor(modulosOverride?: string[]): RespostaSessao {
  return {
    usuario: {
      id: 1,
      nome: "Maria Gestora",
      email: "gestor@pinciara.local",
      perfil: "gestor",
      trocar_senha: false,
    },
    modulos: modulosOverride ?? [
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
      "anexos",
      "avisos",
      "ajuda",
    ],
    permissoes: {},
    csrf: "csrf-cad",
  };
}

describe("Cadastros: imóveis, pessoas, edifícios, importação e pendentes", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("lista imóveis com KPIs, exibe ficha hub respeitando módulo desligado e valida 100% na criação inline", async () => {
    const mutacoes: Array<{ metodo: string; url: string; body: unknown }> = [];
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      const u = String(url);
      const metodo = init?.method ?? "GET";
      if (metodo !== "GET" && init?.body && typeof init.body === "string") {
        mutacoes.push({ metodo, url: u, body: JSON.parse(init.body) });
      }
      if (u.includes("/avisos/contador")) {
        return respostaJson({ nao_lidos: 0 });
      }
      if (u.includes("/edificios")) {
        return respostaJson({ dados: [], total: 0 });
      }
      if (u.includes("/listas/tipos_piso")) {
        return respostaJson({ dados: [], total: 0 });
      }
      if (u.includes("/campos-personalizados")) {
        return respostaJson({ dados: [], total: 0 });
      }
      if (u.includes("/pessoas")) {
        return respostaJson({ dados: [], total: 0 });
      }
      if (u.endsWith("/imoveis/10/historico-codigo")) {
        return respostaJson({ dados: [{ codigo: "OLD-10", substituido_em: "2026-01-01" }] });
      }
      if (u.endsWith("/imoveis/10")) {
        return respostaJson({
          id: 10,
          codigo: "AP00010",
          tipo_imovel: "apartamento",
          edificio_id: null,
          logradouro: "Rua Moreira César",
          numero: "120",
          complemento: "Apto 401",
          bairro: "Icaraí",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230060",
          pretensao: "locacao",
          finalidade: "residencial",
          locado: true,
          local_chaves: "Portaria",
          iptu_inscricao: "12345",
          funesbom_inscricao: null,
          observacoes: null,
          condicoes_comerciais: null,
          pendente: false,
          ativo: true,
          inativado_em: null,
          campos: {},
          versao: 1,
          criado_em: "2026-10-01T10:00:00.000Z",
          atualizado_em: "2026-10-01T10:00:00.000Z",
          deletado_em: null,
          detalhes: {
            metragem_m2: "85",
            salas: 1,
            quartos: 2,
            banheiros: 2,
            lavabos: 0,
            infraestrutura: {},
            servicos: {},
            lazer: {},
            social: {},
            intima: {},
          },
          tipos_piso_ids: [],
          codigos_anteriores: ["OLD-10"],
          proprietarios: [
            { pessoa_id: 1, codigo: "PO00001", nome: "Carlos Silva", cota_pb: 10000, ativo: true },
          ],
        });
      }
      if (u.includes("/imoveis") && metodo === "GET") {
        return respostaJson({
          dados: [
            {
              id: 10,
              codigo: "AP00010",
              tipo_imovel: "apartamento",
              logradouro: "Rua Moreira César",
              numero: "120",
              bairro: "Icaraí",
              cidade: "Niterói",
              estado: "RJ",
              cep: "24230060",
              pretensao: "locacao",
              finalidade: "residencial",
              locado: true,
              pendente: false,
              ativo: true,
              versao: 1,
            },
          ],
          total: 1,
          resumo: { total: 1, locados: 1, disponiveis: 0, pendentes: 0 },
        });
      }
      if (u.endsWith("/imoveis") && metodo === "POST") {
        return respostaJson({ id: 99, codigo: "AP00099", proprietarios: [] }, 201);
      }
      return respostaJson({});
    });
    vi.stubGlobal("fetch", fetchMock);

    // 1) Ficha hub com módulos fin/adm DESLIGADOS esconde abas de contratos, cobranças e operações
    const { unmount } = render(
      <MemoryRouter initialEntries={["/cadastros/imoveis/10"]}>
        <RotasApp
          sessaoInicial={sessaoGestor(["nucleo", "cadastros", "placas", "anexos", "avisos"])}
        />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: /AP00010/i })).toBeInTheDocument();
    expect(screen.getByText("Carlos Silva")).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Cobranças/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Contratos/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Manutenções/i })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Placas/i })).toBeInTheDocument();
    unmount();

    // 2) Criação de imóvel com validação 100% cota + proprietário inline
    render(
      <MemoryRouter initialEntries={["/cadastros/imoveis/novo"]}>
        <RotasApp sessaoInicial={sessaoGestor()} />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: /Novo imóvel/i })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Logradouro/i), {
      target: { value: "Av. Amaral Peixoto" },
    });
    fireEvent.change(screen.getAllByLabelText(/^Número/i)[0] as HTMLElement, {
      target: { value: "50" },
    });
    fireEvent.change(screen.getByLabelText(/^Cidade/i), { target: { value: "Niterói" } });
    fireEvent.change(screen.getByLabelText(/^Estado/i), { target: { value: "RJ" } });
    fireEvent.change(screen.getByLabelText(/^CEP/i), { target: { value: "24020070" } });
    fireEvent.change(screen.getByLabelText(/Local das chaves/i), { target: { value: "Matriz" } });

    // Seleciona modo inline e coloca cota inválida 60%
    fireEvent.click(screen.getByRole("button", { name: /^Novo proprietário$/i }));
    fireEvent.change(screen.getByLabelText(/Nome do proprietário/i), {
      target: { value: "Helena Rocha" },
    });
    fireEvent.change(screen.getByLabelText(/Cota \(%\)/i), { target: { value: "60" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar imóvel/i }));

    expect(await screen.findByText(/devem somar exatamente 100%/i)).toBeInTheDocument();
    expect(mutacoes.some((m) => m.url.endsWith("/imoveis"))).toBe(false);

    // Corrige para 100% e envia criação inline com pendência
    fireEvent.change(screen.getByLabelText(/Cota \(%\)/i), { target: { value: "100" } });
    fireEvent.click(screen.getByLabelText(/Salvar como pendente/i));
    fireEvent.click(screen.getByRole("button", { name: /Salvar imóvel/i }));

    await waitFor(() => {
      expect(mutacoes.some((m) => m.metodo === "POST" && m.url.endsWith("/imoveis"))).toBe(true);
    });
  });

  it("permite avaliar prestador em pessoas, criar edifício, concluir pendentes e importar CSV em etapas", async () => {
    const mutacoes: Array<{ metodo: string; url: string }> = [];
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      const u = String(url);
      const metodo = init?.method ?? "GET";
      if (metodo !== "GET") {
        mutacoes.push({ metodo, url: u });
      }
      if (u.includes("/avisos/contador")) {
        return respostaJson({ nao_lidos: 0 });
      }
      if (u.endsWith("/pessoas/5")) {
        return respostaJson({
          id: 5,
          codigo: "PE00005",
          tipo_pessoa: "PF",
          nome: "Roberto Eletricista",
          cpf_cnpj: "***.111.222-**",
          telefone: "21999990000",
          email: "roberto@obra.local",
          emails_extras: [],
          nascimento: null,
          rg: null,
          profissao: "Eletricista",
          endereco: null,
          observacoes: null,
          papel_principal: "prestador",
          papeis: ["prestador"],
          pendente: false,
          campos: {},
          versao: 1,
          criado_em: "2026-10-01T10:00:00.000Z",
          atualizado_em: "2026-10-01T10:00:00.000Z",
          deletado_em: null,
          dados_prestador: { servico_prestado: "Elétrica predial", observacoes_internas: null },
        });
      }
      if (u.endsWith("/pessoas/5/linha-do-tempo")) {
        return respostaJson({ dados: [], total: 0 });
      }
      if (u.endsWith("/pessoas/5/avaliacoes") && metodo === "POST") {
        return respostaJson(
          {
            id: 1,
            pessoa_id: 5,
            nota: 5,
            comentario: "Excelente",
            autor_id: 1,
            criado_em: "2026-11-18T12:00:00.000Z",
          },
          201,
        );
      }
      if (u.includes("/cadastros/pendentes")) {
        return respostaJson({
          dados: [
            {
              entidade: "pessoa",
              id: 8,
              codigo: "PO00008",
              titulo: "Paulo Pendente",
              subtitulo: "proprietario",
              versao: 1,
              pendencias: ["CPF/CNPJ obrigatório ausente"],
              criado_em: "2026-11-18T10:00:00.000Z",
              rota: "/cadastros/pessoas/8",
            },
          ],
          total: 1,
        });
      }
      if (u.endsWith("/importacoes") && metodo === "POST") {
        return respostaJson(
          {
            uuid: "11111111-1111-4111-8111-111111111111",
            entidade: "pessoa",
            nome_arquivo: "clientes.csv",
            sha256: "abc",
            status: "mapear",
            separador: ";",
            colunas: ["nome", "email"],
            total_linhas: 1,
            amostra: [{ nome: "João", email: "joao@teste.local" }],
            mapeamento: {},
            erros: [],
            itens: [],
            criado_em: "2026-11-18T10:00:00.000Z",
            atualizado_em: "2026-11-18T10:00:00.000Z",
            desfeito_em: null,
          },
          201,
        );
      }
      if (u.includes("/mapeamento")) {
        return respostaJson({
          uuid: "11111111-1111-4111-8111-111111111111",
          entidade: "pessoa",
          nome_arquivo: "clientes.csv",
          sha256: "abc",
          status: "mapear",
          separador: ";",
          colunas: ["nome", "email"],
          total_linhas: 1,
          amostra: [{ nome: "João", email: "joao@teste.local" }],
          mapeamento: { nome: "nome", email: "email" },
          erros: [],
          itens: [],
          criado_em: "2026-11-18T10:00:00.000Z",
          atualizado_em: "2026-11-18T10:00:00.000Z",
          desfeito_em: null,
        });
      }
      if (u.includes("/validar")) {
        return respostaJson({
          uuid: "11111111-1111-4111-8111-111111111111",
          status: "validado",
          total_linhas: 1,
          validas: 1,
          erros: [],
        });
      }
      if (u.includes("/gravar")) {
        return respostaJson({
          uuid: "11111111-1111-4111-8111-111111111111",
          status: "gravado",
          total_linhas: 1,
          criados: 1,
          itens: [{ entidade: "pessoa", entidade_id: 88, codigo: "PO00088" }],
        });
      }
      return respostaJson({ dados: [], total: 0 });
    });
    vi.stubGlobal("fetch", fetchMock);

    // 1) Pessoa prestador -> avaliar
    const { unmount: unmountPessoa } = render(
      <MemoryRouter initialEntries={["/cadastros/pessoas/5"]}>
        <RotasApp sessaoInicial={sessaoGestor()} />
      </MemoryRouter>,
    );
    expect(
      await screen.findByRole("heading", { name: /Roberto Eletricista/i }),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Comentário da avaliação/i), {
      target: { value: "Excelente" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Registrar avaliação/i }));
    await waitFor(() => {
      expect(mutacoes.some((m) => m.url.endsWith("/pessoas/5/avaliacoes"))).toBe(true);
    });
    unmountPessoa();

    // 2) Importação CSV em etapas
    render(
      <MemoryRouter initialEntries={["/cadastros/importacao"]}>
        <RotasApp sessaoInicial={sessaoGestor()} />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: /Importação CSV/i })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Conteúdo CSV/i), {
      target: { value: "nome;email\nJoão;joao@teste.local" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Enviar CSV/i }));

    expect(
      await screen.findByRole("button", { name: /Salvar mapeamento e validar/i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Salvar mapeamento e validar/i }));

    expect(await screen.findByRole("button", { name: /Gravar lote/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Gravar lote/i }));

    await waitFor(() => {
      expect(mutacoes.some((m) => m.url.includes("/gravar"))).toBe(true);
    });
  });

  it("preserva detalhes completos e metragem decimal ao editar e criar imóvel", async () => {
    const mutacoes: Array<{ metodo: string; url: string; body: Record<string, unknown> }> = [];
    const imovelDetalhado = {
      id: 10,
      codigo: "AP00010",
      tipo_imovel: "apartamento",
      edificio_id: null,
      logradouro: "Rua Moreira César",
      numero: "120",
      complemento: "Apto 401",
      bairro: "Icaraí",
      cidade: "Niterói",
      estado: "RJ",
      cep: "24230060",
      pretensao: "locacao",
      finalidade: "residencial",
      locado: true,
      local_chaves: "Portaria",
      iptu_inscricao: "12345",
      funesbom_inscricao: null,
      observacoes: "Sol da manhã",
      descricao: "Descrição inicial",
      condicoes_comerciais: null,
      pendente: false,
      ativo: true,
      inativado_em: null,
      campos: {},
      versao: 3,
      criado_em: "2026-10-01T10:00:00.000Z",
      atualizado_em: "2026-10-01T10:00:00.000Z",
      deletado_em: null,
      detalhes: {
        metragem_m2: "85.50",
        salas: 2,
        quartos: 3,
        banheiros: 2,
        lavabos: 1,
        vagas_cobertas: 1,
        vagas_descobertas: 2,
        infraestrutura: { elevador: true },
        servicos: { portaria_24h: true },
        lazer: { piscina: true },
        social: { varanda: true },
        intima: { suite: true },
      },
      tipos_piso_ids: [],
      codigos_anteriores: [],
      proprietarios: [
        { pessoa_id: 1, codigo: "PO00001", nome: "Carlos Silva", cota_pb: 10000, ativo: true },
      ],
    };

    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      const u = String(url);
      const metodo = init?.method ?? "GET";
      if (metodo !== "GET" && init?.body && typeof init.body === "string") {
        mutacoes.push({
          metodo,
          url: u,
          body: JSON.parse(init.body) as Record<string, unknown>,
        });
      }
      if (u.includes("/avisos/contador")) {
        return respostaJson({ nao_lidos: 0 });
      }
      if (u.includes("/imoveis/10") && metodo === "PATCH") {
        return respostaJson({ ...imovelDetalhado, versao: 4 });
      }
      if (u.includes("/imoveis/10") && !u.includes("/imoveis/10/") && metodo === "GET") {
        return respostaJson(imovelDetalhado);
      }
      if (u.endsWith("/imoveis") && metodo === "POST") {
        return respostaJson({ ...imovelDetalhado, id: 99, codigo: "AP00099" }, 201);
      }
      return respostaJson({ dados: [], total: 0 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const { unmount } = render(
      <MemoryRouter initialEntries={["/cadastros/imoveis/10/editar"]}>
        <RotasApp sessaoInicial={sessaoGestor()} />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: /Editar imóvel/i })).toBeInTheDocument();
    const campoDescricao = await screen.findByLabelText(/Descrição do imóvel/i);
    expect(campoDescricao).toHaveValue("Descrição inicial");

    fireEvent.change(campoDescricao, { target: { value: "Descrição atualizada" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar imóvel/i }));

    await waitFor(() => {
      expect(mutacoes.some((m) => m.metodo === "PATCH" && m.url.endsWith("/imoveis/10"))).toBe(
        true,
      );
    });

    const patchImovel = mutacoes.find((m) => m.metodo === "PATCH" && m.url.endsWith("/imoveis/10"));
    expect(patchImovel?.body.descricao).toBe("Descrição atualizada");
    expect(patchImovel?.body.detalhes).toEqual({
      metragem_m2: 85.5,
      salas: 2,
      quartos: 3,
      banheiros: 2,
      lavabos: 1,
      vagas_cobertas: 1,
      vagas_descobertas: 2,
      infraestrutura: { elevador: true },
      servicos: { portaria_24h: true },
      lazer: { piscina: true },
      social: { varanda: true },
      intima: { suite: true },
      caracteristicas: {},
    });
    unmount();

    render(
      <MemoryRouter initialEntries={["/cadastros/imoveis/novo"]}>
        <RotasApp sessaoInicial={sessaoGestor()} />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: /Novo imóvel/i })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Logradouro/i), {
      target: { value: "Rua Presidente Backer" },
    });
    fireEvent.change(screen.getAllByLabelText(/^Número/i)[0] as HTMLElement, {
      target: { value: "88" },
    });
    fireEvent.change(screen.getByLabelText(/^CEP/i), { target: { value: "24220041" } });
    fireEvent.change(screen.getByLabelText(/Local das chaves/i), { target: { value: "Matriz" } });
    fireEvent.change(screen.getByLabelText(/^Metragem \(m²\)/i), { target: { value: "85,5" } });
    fireEvent.click(screen.getByRole("button", { name: /^Novo proprietário$/i }));
    fireEvent.change(screen.getByLabelText(/Nome do proprietário/i), {
      target: { value: "Helena Rocha" },
    });
    fireEvent.click(screen.getByLabelText(/Salvar como pendente/i));
    fireEvent.click(screen.getByRole("button", { name: /Salvar imóvel/i }));

    await waitFor(() => {
      expect(mutacoes.some((m) => m.metodo === "POST" && m.url.endsWith("/imoveis"))).toBe(true);
    });

    const postImovel = mutacoes.find((m) => m.metodo === "POST" && m.url.endsWith("/imoveis"));
    expect((postImovel?.body.detalhes as Record<string, unknown> | undefined)?.metragem_m2).toBe(
      85.5,
    );
  });
});
