import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  type IndiceReajuste,
  type PapelPessoa,
  PREFIXO_POR_PAPEL,
  PREFIXO_POR_TIPO_IMOVEL,
  type StatusContrato,
  type TipoImovel,
} from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import { registrarLancamentoRazao } from "../src/financeiro/razao/razao.hash.ts";
import { registrarEventoAuditoria } from "../src/nucleo/auditoria/auditoria.hash.ts";
import { criarBanco, fecharPool, obterUrlBancoApp } from "../src/shared-kernel/banco.ts";
import { hashSenha } from "../src/shared-kernel/senha.ts";
import { gerarProximoCodigo } from "../src/shared-kernel/sequencias.ts";
import {
  calcularMultaJurosSintetico,
  competenciasAnteriores,
  EMAILS_SEED,
  gerarCnpjSintetico,
  gerarCpfSintetico,
  gerarTelefoneSintetico,
  SENHA_SEED_PADRAO,
  verificarAmbienteNaoProducao,
} from "./seed-geradores.ts";
import type { BancoDados } from "./types.ts";

function carregarEnv(): void {
  const candidatos = [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../../.env")];
  for (const caminho of candidatos) {
    if (existsSync(caminho) && typeof process.loadEnvFile === "function") {
      process.loadEnvFile(caminho);
      return;
    }
  }
}

function ultimoDiaMes(competencia: string): string {
  const [anoStr, mesStr] = competencia.split("-");
  const ano = Number.parseInt(anoStr ?? "2026", 10);
  const mes = Number.parseInt(mesStr ?? "1", 10);
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return `${competencia}-${String(ultimo).padStart(2, "0")}`;
}

function dataCompetenciaDia(competencia: string, dia: number): string {
  const [anoStr, mesStr] = competencia.split("-");
  const ano = Number.parseInt(anoStr ?? "2026", 10);
  const mes = Number.parseInt(mesStr ?? "1", 10);
  const maxDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return `${competencia}-${String(Math.min(dia, maxDia)).padStart(2, "0")}`;
}

async function limparTabelasMutaveis(tx: Transaction<BancoDados>): Promise<void> {
  // Ordem reversa de dependências FK. Tabelas com cadeia criptográfica (razao, auditoria)
  // e tabelas base do sistema (listas_sistema, feriados, irrf_faixas, etc.) ficam intactas.
  const logsAppendOnlyNaoEncadeados = [
    "nota_versoes",
    "lead_reatribuicoes",
    "lead_interacoes",
    "lead_historico_etapas",
    "contrato_eventos",
    "placa_movimentos",
  ] as const;

  for (const tabela of logsAppendOnlyNaoEncadeados) {
    await sql.raw(`ALTER TABLE public.${tabela} DISABLE TRIGGER USER`).execute(tx);
  }

  try {
    await tx.deleteFrom("ajuda_marcas").execute();
    await tx.deleteFrom("preferencias_avisos").execute();
    await tx.deleteFrom("avisos").execute();
    await tx.deleteFrom("tabela_livre_linhas").execute();
    await tx.deleteFrom("tabelas_livres").execute();
    await tx.deleteFrom("nota_versoes").execute();
    await tx.deleteFrom("notas").where("parent_id", "is not", null).execute();
    await tx.deleteFrom("notas").execute();
    await tx.deleteFrom("agenda_participantes").execute();
    await tx.deleteFrom("agenda_tokens").execute();
    await tx.deleteFrom("agenda_eventos").execute();
    await tx.deleteFrom("kanban_card_rotulos").execute();
    await tx.deleteFrom("kanban_checklist").execute();
    await tx.deleteFrom("kanban_cards").execute();
    await tx.deleteFrom("kanban_rotulos").execute();
    await tx.deleteFrom("kanban_colunas").execute();
    await tx.deleteFrom("kanban_quadros").execute();
    await tx.deleteFrom("trocas_titularidade").execute();
    await tx.deleteFrom("tributos_imovel").execute();
    await tx.deleteFrom("seguro_sinistros").execute();
    await tx.deleteFrom("seguros").execute();
    await tx.deleteFrom("vistoria_itens").execute();
    await tx.deleteFrom("vistorias").execute();
    await tx.deleteFrom("manutencao_orcamentos").execute();
    await tx.deleteFrom("manutencoes").execute();
    await tx.deleteFrom("negocios_contatos").execute();
    await tx.deleteFrom("negocios_cartoes").execute();
    await tx.deleteFrom("negocios_ciclos").execute();
    await tx.deleteFrom("lead_reatribuicoes").execute();
    await tx.deleteFrom("lead_followups").execute();
    await tx.deleteFrom("lead_interacoes").execute();
    await tx.deleteFrom("lead_historico_etapas").execute();
    await tx.deleteFrom("lead_imoveis").execute();
    await tx.deleteFrom("leads").execute();
    await tx.deleteFrom("conciliacao_itens").execute();
    await tx.deleteFrom("arquivos_bancarios").execute();
    await tx.deleteFrom("grade_marcas").execute();
    await tx.deleteFrom("fechamentos_mes").execute();
    await tx.deleteFrom("regua_notificacoes").execute();
    await tx.deleteFrom("repasses").execute();
    await tx.deleteFrom("creditos_contrato").execute();
    await tx.deleteFrom("baixas").execute();
    await tx.deleteFrom("cobranca_itens").execute();
    await tx.deleteFrom("cobrancas").execute();
    await tx.deleteFrom("despesas").execute();
    await tx.deleteFrom("contrato_eventos").execute();
    await tx.deleteFrom("reajustes").execute();
    await tx.deleteFrom("garantias").execute();
    await tx.deleteFrom("contrato_inquilinos").execute();
    await tx.deleteFrom("contratos").execute();
    await tx.deleteFrom("indices_economicos").execute();
    await tx.deleteFrom("placa_movimentos").execute();
    await tx.deleteFrom("placas").execute();
    await tx.deleteFrom("imovel_proprietarios").execute();
    await tx.deleteFrom("imovel_pisos").execute();
    await tx.deleteFrom("imovel_detalhes").execute();
    await tx.deleteFrom("imoveis_codigos_historico").execute();
    await tx.deleteFrom("pessoa_inquilino").execute();
    await tx.deleteFrom("imoveis").execute();
    await tx.deleteFrom("edificios").execute();
    await tx.deleteFrom("prestador_avaliacoes").execute();
    await tx.deleteFrom("pessoa_prestador").execute();
    await tx.deleteFrom("pessoa_fiador").execute();
    await tx.deleteFrom("pessoa_fornecedor").execute();
    await tx.deleteFrom("pessoa_corretor").execute();
    await tx.deleteFrom("pessoa_proprietario").execute();
    await tx.deleteFrom("pessoa_papeis").execute();
    await tx.deleteFrom("pessoas").execute();
    await tx.deleteFrom("sessoes").execute();
    await tx
      .deleteFrom("usuarios")
      .where("email", "in", [...EMAILS_SEED])
      .execute();
  } finally {
    for (const tabela of logsAppendOnlyNaoEncadeados) {
      await sql.raw(`ALTER TABLE public.${tabela} ENABLE TRIGGER USER`).execute(tx);
    }
  }
}

export interface ResumoSeed {
  executado: boolean;
  usuarios: number;
  pessoas: number;
  edificios: number;
  imoveis: number;
  placas: number;
  contratos: number;
  cobrancas: number;
  baixas: number;
  repasses: number;
  despesas: number;
  razao: number;
  leads: number;
  manutencoes: number;
  vistorias: number;
  seguros: number;
  tributos: number;
  kanbanCards: number;
  agendaEventos: number;
  notas: number;
}

export async function executarSeed(
  db: Kysely<BancoDados>,
  opcoes: { reset?: boolean } = {},
): Promise<ResumoSeed> {
  const reset = opcoes.reset ?? false;

  const existente = await db
    .selectFrom("usuarios")
    .select("id")
    .where("email", "=", EMAILS_SEED[0])
    .executeTakeFirst();

  if (existente && !reset) {
    return {
      executado: false,
      usuarios: 0,
      pessoas: 0,
      edificios: 0,
      imoveis: 0,
      placas: 0,
      contratos: 0,
      cobrancas: 0,
      baixas: 0,
      repasses: 0,
      despesas: 0,
      razao: 0,
      leads: 0,
      manutencoes: 0,
      vistorias: 0,
      seguros: 0,
      tributos: 0,
      kanbanCards: 0,
      agendaEventos: 0,
      notas: 0,
    };
  }

  const senhaHash = await hashSenha(SENHA_SEED_PADRAO);

  return db.transaction().execute(async (tx) => {
    if (reset) {
      await limparTabelasMutaveis(tx);
    }

    const listas = await tx
      .selectFrom("listas_sistema")
      .select(["id", "lista"])
      .where("ativo", "=", true)
      .execute();
    const portaisIds = listas.filter((l) => l.lista === "portais_origem").map((l) => l.id);
    const pisosIds = listas.filter((l) => l.lista === "tipos_piso").map((l) => l.id);
    if (portaisIds.length === 0) {
      const portal = await tx
        .insertInto("listas_sistema")
        .values({
          lista: "portais_origem",
          codigo: "SEED_PORTAL",
          nome: "Portal Seed",
          ativo: true,
          ordem: 99,
        })
        .returning("id")
        .executeTakeFirstOrThrow();
      portaisIds.push(portal.id);
    }

    // 1. Núcleo: 4 usuários de teste
    const perfisSeed = [
      { nome: "Gestor Seed", email: EMAILS_SEED[0], perfil: "gestor" as const },
      { nome: "Financeiro Seed", email: EMAILS_SEED[1], perfil: "financeiro" as const },
      { nome: "Administrativo Seed", email: EMAILS_SEED[2], perfil: "administrativo" as const },
      { nome: "Comercial Seed", email: EMAILS_SEED[3], perfil: "comercial" as const },
    ];
    const usuariosInseridos = await tx
      .insertInto("usuarios")
      .values(
        perfisSeed.map((u, idx) => ({
          nome: u.nome,
          email: u.email,
          telefone: gerarTelefoneSintetico(900 + idx),
          perfil: u.perfil,
          senha_hash: senhaHash,
          ativo: true,
          trocar_senha: false,
          cor_tema: null,
        })),
      )
      .returning(["id", "perfil"])
      .execute();

    const gestorId = usuariosInseridos.find((u) => u.perfil === "gestor")!.id;
    const financeiroId = usuariosInseridos.find((u) => u.perfil === "financeiro")!.id;
    const comercialId = usuariosInseridos.find((u) => u.perfil === "comercial")!.id;

    // 2. Cadastros Parte 1: proprietários (45), fiadores (12), corretores (8), fornecedores (5), prestadores (5)
    const criarPessoaComPapel = async (
      idx: number,
      papel: PapelPessoa,
      nome: string,
      tipoPessoa: "PF" | "PJ" = "PF",
    ): Promise<number> => {
      const codigo = await gerarProximoCodigo(tx, PREFIXO_POR_PAPEL[papel]);
      const cpfCnpj = tipoPessoa === "PF" ? gerarCpfSintetico(idx) : gerarCnpjSintetico(idx);
      const pessoa = await tx
        .insertInto("pessoas")
        .values({
          codigo,
          tipo_pessoa: tipoPessoa,
          nome,
          cpf_cnpj: cpfCnpj,
          telefone: gerarTelefoneSintetico(idx),
          email: `pessoa.${papel}.${idx}@exemplo.test`,
          emails_extras: JSON.stringify([]),
          nascimento: tipoPessoa === "PF" ? "1985-05-15" : null,
          rg: null,
          profissao: tipoPessoa === "PF" ? "Profissional Liberal" : null,
          endereco: JSON.stringify({ cidade: "São Paulo", estado: "SP", cep: "01310100" }),
          observacoes: null,
          papel_principal: papel,
          pendente: false,
          campos: JSON.stringify({}),
          criado_por: gestorId,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      await tx.insertInto("pessoa_papeis").values({ pessoa_id: pessoa.id, papel }).execute();
      return pessoa.id;
    };

    let docSeq = 1000;
    const proprietariosIds: number[] = [];
    for (let i = 0; i < 45; i += 1) {
      const pj = i % 5 === 0;
      const id = await criarPessoaComPapel(
        ++docSeq,
        "proprietario",
        pj ? `Investimentos Imobiliários ${i + 1} Ltda` : `Proprietário Silva ${i + 1}`,
        pj ? "PJ" : "PF",
      );
      await tx
        .insertInto("pessoa_proprietario")
        .values({
          pessoa_id: id,
          pix_chave: `pix.prop.${i + 1}@exemplo.test`,
          banco: "341",
          agencia: "0001",
          conta: String(10000 + i),
          dia_repasse: 10,
        })
        .execute();
      proprietariosIds.push(id);
    }

    const fiadoresIds: number[] = [];
    for (let i = 0; i < 12; i += 1) {
      const id = await criarPessoaComPapel(++docSeq, "fiador", `Fiador Souza ${i + 1}`);
      await tx
        .insertInto("pessoa_fiador")
        .values({ pessoa_id: id, renda_centavos: 1_500_000n, patrimonio_centavos: 80_000_000n })
        .execute();
      fiadoresIds.push(id);
    }

    const corretoresIds: number[] = [];
    for (let i = 0; i < 8; i += 1) {
      const id = await criarPessoaComPapel(++docSeq, "corretor", `Corretor Mendes ${i + 1}`);
      await tx
        .insertInto("pessoa_corretor")
        .values({
          pessoa_id: id,
          creci: `CRECI-${10000 + i}-F`,
          usuario_id: i === 0 ? comercialId : null,
        })
        .execute();
      corretoresIds.push(id);
    }

    const fornecedoresIds: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      const id = await criarPessoaComPapel(
        ++docSeq,
        "fornecedor",
        `Fornecedor Central ${i + 1} Ltda`,
        "PJ",
      );
      await tx
        .insertInto("pessoa_fornecedor")
        .values({ pessoa_id: id, ramo: "Materiais e Serviços" })
        .execute();
      fornecedoresIds.push(id);
    }

    const prestadoresIds: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      const id = await criarPessoaComPapel(++docSeq, "prestador", `Prestador Técnico ${i + 1}`);
      await tx
        .insertInto("pessoa_prestador")
        .values({
          pessoa_id: id,
          servico_prestado: "Elétrica e Hidráulica",
          observacoes_internas: null,
        })
        .execute();
      await tx
        .insertInto("prestador_avaliacoes")
        .values({
          pessoa_id: id,
          papel: "prestador",
          nota: 4 + (i % 2),
          comentario: "Atendimento ágil",
          autor_id: gestorId,
        })
        .execute();
      prestadoresIds.push(id);
    }

    // Edifícios (12) e Imóveis (100)
    const edificiosIds: number[] = [];
    for (let i = 0; i < 12; i += 1) {
      const codigo = await gerarProximoCodigo(tx, "ED");
      const ed = await tx
        .insertInto("edificios")
        .values({
          codigo,
          nome: `Edifício Pinciara ${i + 1}`,
          endereco: `Av. Paulista, ${100 + i * 50} - São Paulo/SP`,
          administradora: `Admin Condo ${i + 1}`,
          observacoes: null,
          criado_por: gestorId,
        })
        .returning("id")
        .executeTakeFirstOrThrow();
      edificiosIds.push(ed.id);
    }

    const tiposImovel: TipoImovel[] = [
      "apartamento",
      "casa",
      "sala",
      "loja",
      "cobertura",
      "galpao",
    ];
    const bairros = ["Bela Vista", "Pinheiros", "Moema", "Itaim Bibi", "Vila Mariana", "Perdizes"];
    const imoveisIds: number[] = [];

    for (let i = 0; i < 100; i += 1) {
      const tipo = tiposImovel[i % tiposImovel.length]!;
      const codigo = await gerarProximoCodigo(tx, PREFIXO_POR_TIPO_IMOVEL[tipo]);
      const usaEdificio = tipo === "apartamento" || tipo === "sala" || tipo === "cobertura";
      const imovel = await tx
        .insertInto("imoveis")
        .values({
          codigo,
          tipo_imovel: tipo,
          edificio_id: usaEdificio ? edificiosIds[i % edificiosIds.length]! : null,
          logradouro: `Rua das Palmeiras ${i + 1}`,
          numero: String(10 + i),
          complemento: usaEdificio ? `Conj. ${101 + (i % 20)}` : null,
          bairro: bairros[i % bairros.length]!,
          cidade: "São Paulo",
          estado: "SP",
          cep: `0131${String(1000 + i).slice(-4)}`,
          pretensao: i % 10 === 0 ? "ambos" : "locacao",
          finalidade:
            tipo === "sala" || tipo === "loja" || tipo === "galpao" ? "comercial" : "residencial",
          locado: i < 65,
          local_chaves: i < 65 ? "Com inquilino" : "Na imobiliária",
          iptu_inscricao: `100200${String(i).padStart(4, "0")}`,
          funesbom_inscricao: null,
          observacoes: null,
          condicoes_comerciais: null,
          pendente: false,
          campos: JSON.stringify({}),
          criado_por: gestorId,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      imoveisIds.push(imovel.id);

      await tx
        .insertInto("imovel_detalhes")
        .values({
          imovel_id: imovel.id,
          metragem_m2: String(45 + (i % 150)),
          salas: 1,
          quartos: tipo === "apartamento" || tipo === "casa" ? 2 + (i % 3) : 0,
          banheiros: 1 + (i % 3),
          lavabos: i % 2,
          vagas_cobertas: 1 + (i % 2),
          vagas_descobertas: 0,
          infraestrutura: JSON.stringify([]),
          servicos: JSON.stringify([]),
          lazer: JSON.stringify([]),
          social: JSON.stringify([]),
          intima: JSON.stringify([]),
        })
        .execute();

      if (pisosIds.length > 0) {
        await tx
          .insertInto("imovel_pisos")
          .values({ imovel_id: imovel.id, tipo_piso_id: pisosIds[i % pisosIds.length]! })
          .execute();
      }

      const prop1 = proprietariosIds[i % proprietariosIds.length]!;
      if (i % 5 === 0) {
        const prop2 = proprietariosIds[(i + 1) % proprietariosIds.length]!;
        await tx
          .insertInto("imovel_proprietarios")
          .values([
            { imovel_id: imovel.id, pessoa_id: prop1, cota_pb: 5000, ativo: true },
            { imovel_id: imovel.id, pessoa_id: prop2, cota_pb: 5000, ativo: true },
          ])
          .execute();
      } else {
        await tx
          .insertInto("imovel_proprietarios")
          .values({ imovel_id: imovel.id, pessoa_id: prop1, cota_pb: 10_000, ativo: true })
          .execute();
      }
    }

    // Placas (30)
    for (let i = 0; i < 30; i += 1) {
      const codigo = await gerarProximoCodigo(tx, "PC");
      const utilizada = i < 20;
      const imovelPlacaId = utilizada ? imoveisIds[65 + i]! : null;
      const placa = await tx
        .insertInto("placas")
        .values({
          codigo,
          altura_cm: 60,
          comprimento_cm: 90,
          material: i % 2 === 0 ? "lona" : "adesivo",
          pretensao: "alugue",
          estado: utilizada ? "utilizada" : "estoque",
          imovel_id: imovelPlacaId,
          data_instalacao: utilizada ? "2026-06-01" : null,
          data_expiracao: null,
          data_remocao: null,
          responsavel_id: usuariosInseridos[i % usuariosInseridos.length]!.id,
          foto_anexo_id: null,
          observacoes: null,
          criado_por: gestorId,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      await tx
        .insertInto("placa_movimentos")
        .values({
          placa_id: placa.id,
          usuario_id: gestorId,
          de_estado: null,
          para_estado: utilizada ? "utilizada" : "estoque",
          de_imovel_id: null,
          para_imovel_id: imovelPlacaId,
          observacao: "Carga inicial seed",
        })
        .execute();
    }

    // 3. Cadastros Parte 2: Inquilinos (75) -> total pessoas = 45+12+8+5+5+75 = 150
    const inquilinosIds: number[] = [];
    for (let i = 0; i < 75; i += 1) {
      const id = await criarPessoaComPapel(++docSeq, "inquilino", `Inquilino Oliveira ${i + 1}`);
      await tx
        .insertInto("pessoa_inquilino")
        .values({
          pessoa_id: id,
          imovel_referencia_id: imoveisIds[i % imoveisIds.length]!,
          portal_origem_id: portaisIds[i % portaisIds.length]!,
          renda_centavos: 900_000n,
          garantia_observacao: null,
        })
        .execute();
      inquilinosIds.push(id);
    }

    // 4. Contratos (80) e Índices Econômicos
    const competencias = competenciasAnteriores(7);
    const indices: IndiceReajuste[] = ["IGP-M", "IPCA"];
    for (const indice of indices) {
      for (let m = 0; m < competencias.length; m += 1) {
        await tx
          .insertInto("indices_economicos")
          .values({
            indice,
            competencia: competencias[m]!,
            variacao_pb: 45 + m * 3,
            acumulado_12m_pb: 480 + m * 10,
            criado_por: gestorId,
          })
          .onConflict((oc) => oc.columns(["indice", "competencia"]).doNothing())
          .execute();
      }
    }

    const contratosSeed: Array<{
      id: number;
      imovelId: number;
      status: StatusContrato;
      aluguelCentavos: bigint;
      diaVencimento: number;
      taxaAdmPb: number;
    }> = [];

    for (let i = 0; i < 80; i += 1) {
      const status: StatusContrato =
        i < 55 ? "ativo" : i < 65 ? "em_renovacao" : i < 75 ? "encerrado" : "rescindido";
      const imovelId = imoveisIds[i]!;
      const inquilinoId = inquilinosIds[i % inquilinosIds.length]!;
      const fiadorId = i % 3 === 0 ? fiadoresIds[i % fiadoresIds.length]! : null;
      const aluguelCentavos = BigInt(220_000 + (i % 15) * 35_000);
      const diaVencimento = 5 + (i % 20);
      const codigo = await gerarProximoCodigo(tx, "CT");

      const contrato = await tx
        .insertInto("contratos")
        .values({
          codigo,
          imovel_id: imovelId,
          fiador_id: fiadorId,
          status,
          tipo_locacao: i % 4 === 0 ? "comercial" : "residencial",
          inicio: "2025-01-01",
          fim: status === "encerrado" || status === "rescindido" ? "2026-08-31" : "2027-12-31",
          data_base: "2025-01-01",
          dia_vencimento: diaVencimento,
          aluguel_centavos: aluguelCentavos.toString(),
          taxa_adm_pb: 1000,
          indice_reajuste: i % 2 === 0 ? "IGP-M" : "IPCA",
          multa_rescisao_meses: 3,
          multa_rescisao_centavos: (aluguelCentavos * 3n).toString(),
          observacoes: null,
          campos: JSON.stringify({}),
          ativado_em: new Date("2025-01-01T10:00:00Z"),
          encerrado_em:
            status === "encerrado" || status === "rescindido"
              ? new Date("2026-08-31T18:00:00Z")
              : null,
          criado_por: gestorId,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      contratosSeed.push({
        id: contrato.id,
        imovelId,
        status,
        aluguelCentavos,
        diaVencimento,
        taxaAdmPb: 1000,
      });

      await tx
        .insertInto("contrato_inquilinos")
        .values({ contrato_id: contrato.id, pessoa_id: inquilinoId, cota_pb: 10_000, ativo: true })
        .execute();

      await tx
        .insertInto("garantias")
        .values({
          contrato_id: contrato.id,
          tipo: fiadorId ? "fiador" : i % 2 === 0 ? "caucao" : "seguro_fianca",
          status: status === "encerrado" || status === "rescindido" ? "liberada" : "ativa",
          fiador_pessoa_id: fiadorId,
          valor_centavos: fiadorId ? null : (aluguelCentavos * 3n).toString(),
          apolice_ou_titulo: fiadorId ? null : `GAR-${contrato.id}`,
          seguradora: fiadorId || i % 2 === 0 ? null : "Porto Seguro",
          observacoes: null,
          criado_por: gestorId,
        })
        .execute();

      if (i < 15) {
        const reajustado = (aluguelCentavos * 10500n) / 10000n;
        await tx
          .insertInto("reajustes")
          .values({
            contrato_id: contrato.id,
            indice: "IGP-M",
            competencia: competencias[1]!,
            data_aniversario: "2026-01-01",
            aluguel_anterior_centavos: aluguelCentavos.toString(),
            variacao_indice_pb: 500,
            variacao_aplicada_pb: 500,
            aluguel_reajustado_centavos: reajustado.toString(),
            deflacao_bloqueada: false,
            permitir_deflacao: false,
            criado_por: gestorId,
          })
          .execute();
      }

      await tx
        .insertInto("contrato_eventos")
        .values({
          contrato_id: contrato.id,
          tipo: "ativacao",
          data_evento: "2025-01-01",
          payload: JSON.stringify({ origem: "seed" }),
          criado_por: gestorId,
        })
        .execute();
    }

    // 5. Financeiro: 7 meses de cobranças, baixas, repasses, despesas e razão
    let qtdCobrancas = 0;
    let qtdBaixas = 0;
    let qtdRepasses = 0;
    let qtdDespesas = 0;
    let qtdRazao = 0;

    // Cache proprietários por imóvel para gerar repasses corretos
    const propsRows = await tx
      .selectFrom("imovel_proprietarios")
      .select(["imovel_id", "pessoa_id", "cota_pb"])
      .where("ativo", "=", true)
      .execute();
    const propsPorImovel = new Map<number, Array<{ pessoaId: number; cotaPb: number }>>();
    for (const r of propsRows) {
      const lista = propsPorImovel.get(r.imovel_id) ?? [];
      lista.push({ pessoaId: r.pessoa_id, cotaPb: r.cota_pb });
      propsPorImovel.set(r.imovel_id, lista);
    }

    for (let m = 0; m < competencias.length; m += 1) {
      const comp = competencias[m]!;
      const ehMesAtual = m === competencias.length - 1;
      const ehMesAnterior = m === competencias.length - 2;

      for (let cIdx = 0; cIdx < contratosSeed.length; cIdx += 1) {
        const ct = contratosSeed[cIdx]!;
        if ((ct.status === "encerrado" || ct.status === "rescindido") && m >= 4) {
          continue;
        }

        const vencimento = dataCompetenciaDia(comp, ct.diaVencimento);
        const iptuCentavos = 25_000n;
        const nominalCentavos = ct.aluguelCentavos + iptuCentavos;

        let statusCobranca: "paga" | "aberta" | "atrasada" = "paga";
        if (ehMesAtual) {
          statusCobranca = cIdx % 3 === 0 ? "paga" : cIdx % 3 === 1 ? "aberta" : "atrasada";
        } else if (ehMesAnterior && cIdx % 5 === 0) {
          statusCobranca = "atrasada";
        }

        const cobranca = await tx
          .insertInto("cobrancas")
          .values({
            contrato_id: ct.id,
            competencia: comp,
            vencimento_base: vencimento,
            vencimento_efetivo: vencimento,
            valor_nominal_centavos: nominalCentavos.toString(),
            pro_rata: false,
            dias_vigencia: 30,
            dias_mes: 30,
            status: statusCobranca,
            observacoes: null,
            criado_por: financeiroId,
          })
          .returning("id")
          .executeTakeFirstOrThrow();
        qtdCobrancas += 1;

        await tx
          .insertInto("cobranca_itens")
          .values([
            {
              cobranca_id: cobranca.id,
              tipo: "aluguel",
              descricao: `Aluguel ${comp}`,
              valor_centavos: ct.aluguelCentavos.toString(),
              repassavel: true,
              recobrado_de_despesa_id: null,
              criado_por: financeiroId,
            },
            {
              cobranca_id: cobranca.id,
              tipo: "iptu",
              descricao: `IPTU ${comp}`,
              valor_centavos: iptuCentavos.toString(),
              repassavel: false,
              recobrado_de_despesa_id: null,
              criado_por: financeiroId,
            },
          ])
          .execute();

        if (statusCobranca === "atrasada") {
          await tx
            .insertInto("regua_notificacoes")
            .values({
              cobranca_id: cobranca.id,
              etapa: "D+3",
              status: "simulado",
              enviado_realmente: false,
              texto: `Cobrança ${comp} em atraso desde ${vencimento}.`,
            })
            .execute();
        }

        if (statusCobranca === "paga") {
          const diasAtraso = cIdx % 7 === 0 ? 4 : 0;
          const { multaCentavos, jurosCentavos } = calcularMultaJurosSintetico(
            nominalCentavos,
            diasAtraso,
          );
          const totalDevido = nominalCentavos + multaCentavos + jurosCentavos;

          const baixa = await tx
            .insertInto("baixas")
            .values({
              cobranca_id: cobranca.id,
              data_pagamento: vencimento,
              forma: cIdx % 2 === 0 ? "boleto" : "pix",
              valor_nominal_centavos: nominalCentavos.toString(),
              multa_centavos: multaCentavos.toString(),
              juros_centavos: jurosCentavos.toString(),
              total_devido_centavos: totalDevido.toString(),
              valor_pago_centavos: totalDevido.toString(),
              excedente_centavos: "0",
              status: "ativa",
              origem: "manual",
              registrado_por: financeiroId,
            })
            .returning("id")
            .executeTakeFirstOrThrow();
          qtdBaixas += 1;

          await registrarLancamentoRazao(tx, {
            data: vencimento,
            competencia: comp,
            tipo: "recebimento_aluguel",
            categoria: "aluguel_cobranca",
            valor_centavos: totalDevido,
            referencia_tipo: "baixa",
            referencia_id: BigInt(baixa.id),
            descricao: `Recebimento cobrança #${cobranca.id} (${comp})`,
          });
          qtdRazao += 1;

          const props = propsPorImovel.get(ct.imovelId) ?? [];
          for (const prop of props) {
            const baseProp = (ct.aluguelCentavos * BigInt(prop.cotaPb)) / 10_000n;
            const taxaAdm = (baseProp * BigInt(ct.taxaAdmPb)) / 10_000n;
            const liquido = baseProp - taxaAdm;
            const repasseStatus = m <= 4 ? "transferido" : m === 5 ? "autorizado" : "previsto";

            const repasse = await tx
              .insertInto("repasses")
              .values({
                cobranca_id: cobranca.id,
                baixa_id: baixa.id,
                proprietario_pessoa_id: prop.pessoaId,
                cota_pb: prop.cotaPb,
                base_centavos: baseProp.toString(),
                taxa_administracao_centavos: taxaAdm.toString(),
                irrf_centavos: "0",
                valor_liquido_centavos: liquido.toString(),
                status: repasseStatus,
                previsto_para: ultimoDiaMes(comp),
                autorizado_em: repasseStatus !== "previsto" ? new Date() : null,
                autorizado_por: repasseStatus !== "previsto" ? financeiroId : null,
                transferido_em: repasseStatus === "transferido" ? new Date() : null,
                transferido_por: repasseStatus === "transferido" ? financeiroId : null,
                observacoes: null,
              })
              .returning("id")
              .executeTakeFirstOrThrow();
            qtdRepasses += 1;

            if (repasseStatus === "transferido") {
              await registrarLancamentoRazao(tx, {
                data: ultimoDiaMes(comp),
                competencia: comp,
                tipo: "repasse_proprietario",
                categoria: "repasse_proprietario",
                valor_centavos: -liquido,
                referencia_tipo: "repasse",
                referencia_id: BigInt(repasse.id),
                descricao: `Repasse #${repasse.id} (${comp})`,
              });
              qtdRazao += 1;
            }
          }
        }
      }
    }

    // Despesas (40)
    for (let i = 0; i < 40; i += 1) {
      const comp = competencias[i % competencias.length]!;
      const ct = contratosSeed[i % 50]!;
      const paga = i < 28;
      const valor = BigInt(18_000 + (i % 10) * 5_000);
      const codigo = await gerarProximoCodigo(tx, "DP");
      const desp = await tx
        .insertInto("despesas")
        .values({
          codigo,
          imovel_id: ct.imovelId,
          contrato_id: ct.id,
          categoria: i % 2 === 0 ? "manutencao" : "condominio",
          descricao: `Despesa operacional #${i + 1}`,
          valor_centavos: valor.toString(),
          vencimento: dataCompetenciaDia(comp, 15),
          competencia: comp,
          favorecido: `Fornecedor Central ${(i % 5) + 1} Ltda`,
          favorecido_id: fornecedoresIds[i % fornecedoresIds.length]!,
          recobrar: false,
          status: paga ? "paga" : "aberta",
          paga_em: paga ? dataCompetenciaDia(comp, 15) : null,
          criado_por: financeiroId,
        })
        .returning("id")
        .executeTakeFirstOrThrow();
      qtdDespesas += 1;

      if (paga) {
        await registrarLancamentoRazao(tx, {
          data: dataCompetenciaDia(comp, 15),
          competencia: comp,
          tipo: "despesa_imovel",
          categoria: "despesa_imovel",
          valor_centavos: -valor,
          referencia_tipo: "despesa",
          referencia_id: BigInt(desp.id),
          descricao: `Pagamento despesa ${codigo}`,
        });
        qtdRazao += 1;
      }
    }

    // Fechamento do mês mais antigo (após despesas/cobranças da competência)
    await tx
      .insertInto("fechamentos_mes")
      .values({
        competencia: competencias[0]!,
        status: "fechado",
        fechado_por: financeiroId,
        fechado_em: new Date(),
        simulacao: JSON.stringify({ origem: "seed" }),
      })
      .onConflict((oc) => oc.column("competencia").doNothing())
      .execute();

    // 6. Comercial: 200 Leads + Negócios Bimestrais
    const etapas = [
      "novo",
      "contato",
      "visita",
      "proposta",
      "negociacao",
      "ganho",
      "perdido",
    ] as const;
    const leadsIds: number[] = [];
    for (let i = 0; i < 200; i += 1) {
      const codigo = await gerarProximoCodigo(tx, "LE");
      const ehContato = i % 10 === 0;
      const etapa = ehContato ? "novo" : etapas[i % etapas.length]!;
      const lead = await tx
        .insertInto("leads")
        .values({
          codigo,
          tipo_registro: ehContato ? "contato" : "lead",
          nome: `Interessado Lead ${i + 1}`,
          telefone: gerarTelefoneSintetico(5000 + i),
          email: `lead.${i + 1}@exemplo.test`,
          portal_origem_id: portaisIds[i % portaisIds.length]!,
          corretor_id: corretoresIds[i % corretoresIds.length]!,
          etapa,
          motivo_perda: etapa === "perdido" ? "preco" : null,
          motivo_detalhe: etapa === "perdido" ? "Orçamento acima do limite" : null,
          status_sla: etapa === "novo" ? "pendente" : "cumprido",
          data_limite_sla: new Date(Date.now() + 86_400_000),
          data_primeiro_contato: etapa === "novo" ? null : new Date(),
          orcamento_centavos: BigInt(300_000 + (i % 10) * 40_000),
          preferencias: "Próximo ao metrô",
          campos: {},
          criado_por: comercialId,
          inquilino_pessoa_id: etapa === "ganho" ? inquilinosIds[i % inquilinosIds.length]! : null,
        })
        .returning("id")
        .executeTakeFirstOrThrow();
      leadsIds.push(lead.id);

      await tx
        .insertInto("lead_imoveis")
        .values({
          lead_id: lead.id,
          imovel_id: imoveisIds[i % imoveisIds.length]!,
          prioridade: 1,
          interesse: i % 3 === 0 ? "alto" : "medio",
        })
        .execute();

      if (i % 2 === 0) {
        await tx
          .insertInto("lead_interacoes")
          .values({
            lead_id: lead.id,
            canal: i % 4 === 0 ? "whatsapp" : "telefone",
            direcao: "realizada",
            resultado: "Contato inicial realizado com sucesso.",
            usuario_id: comercialId,
          })
          .execute();
      }
      if (i % 3 === 0) {
        await tx
          .insertInto("lead_followups")
          .values({
            lead_id: lead.id,
            tipo: "whatsapp",
            data_agendada: "2026-12-01",
            observacao: "Retornar com disponibilidade",
            status: "pendente",
            usuario_id: comercialId,
          })
          .execute();
      }
    }

    const ciclo = await tx
      .insertInto("negocios_ciclos")
      .values({
        inicio: competencias[competencias.length - 1]! + "-01",
        duracao_dias: 60,
        estado: "aberto",
        criado_por: comercialId,
      })
      .returning("id")
      .executeTakeFirstOrThrow();

    for (let i = 0; i < 20; i += 1) {
      const col = (["atualizar", "contatado", "atualizado", "retirado"] as const)[i % 4]!;
      const cartao = await tx
        .insertInto("negocios_cartoes")
        .values({
          ciclo_id: ciclo.id,
          proprietario_pessoa_id: proprietariosIds[i]!,
          coluna: col,
          ultimo_contato_em: col === "atualizar" ? null : new Date(),
          ultimo_atualizado_em: col === "atualizado" ? new Date() : null,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      if (col !== "atualizar") {
        await tx
          .insertInto("negocios_contatos")
          .values({ cartao_id: cartao.id, canal: "whatsapp", usuario_id: comercialId })
          .execute();
      }
    }

    // 7. Operações: Manutenções (25), Vistorias (25), Seguros (20), Tributos (40), Trocas (10)
    for (let i = 0; i < 25; i += 1) {
      const ct = contratosSeed[i]!;
      const codigoMa = await gerarProximoCodigo(tx, "MA");
      const man = await tx
        .insertInto("manutencoes")
        .values({
          codigo: codigoMa,
          imovel_id: ct.imovelId,
          contrato_id: ct.id,
          categoria: i % 2 === 0 ? "hidraulica" : "eletrica",
          descricao: `Manutenção preventiva/corretiva #${i + 1}`,
          prioridade: i % 4 === 0 ? "urgente" : "media",
          responsavel_custo: "proprietario",
          estado: i < 10 ? "concluida" : i < 18 ? "em_execucao" : "aberta",
          teto_aplicado_centavos: 50_000n,
          prestador_id: prestadoresIds[i % prestadoresIds.length]!,
          despesa_id: null,
          cobranca_id: null,
          recorrente: false,
          observacoes: null,
          criado_por: gestorId,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      await tx
        .insertInto("manutencao_orcamentos")
        .values({
          manutencao_id: man.id,
          fornecedor_pessoa_id: fornecedoresIds[i % fornecedoresIds.length]!,
          valor_centavos: 45_000n,
          descricao: "Orçamento padrão",
          aprovado: i < 18,
          aprovado_por: i < 18 ? "sistema" : null,
          aprovado_em: i < 18 ? new Date() : null,
          criado_por: gestorId,
        })
        .execute();

      const codigoVt = await gerarProximoCodigo(tx, "VT");
      const vist = await tx
        .insertInto("vistorias")
        .values({
          codigo: codigoVt,
          imovel_id: ct.imovelId,
          contrato_id: ct.id,
          tipo: i % 3 === 0 ? "entrada" : "rotina",
          data: "2026-06-15",
          laudo_emitido_em: i < 15 ? new Date() : null,
          prazo_contestacao_ate: "2026-06-30",
          estado: i < 15 ? "emitida" : "rascunho",
          criado_por: gestorId,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      await tx
        .insertInto("vistoria_itens")
        .values({
          vistoria_id: vist.id,
          comodo: "Sala",
          item: "Pintura e piso",
          estado: "bom",
          observacao: "Sem avarias",
          anexo_ids: [],
          criado_por: gestorId,
        })
        .execute();
    }

    for (let i = 0; i < 20; i += 1) {
      const ct = contratosSeed[i]!;
      const codigoSe = await gerarProximoCodigo(tx, "SE");
      const seg = await tx
        .insertInto("seguros")
        .values({
          codigo: codigoSe,
          imovel_id: ct.imovelId,
          contrato_id: ct.id,
          seguradora: i % 2 === 0 ? "Porto Seguro" : "Tokio Marine",
          apolice: `APOL-${10000 + i}`,
          vigencia_inicio: "2026-01-01",
          vigencia_fim: "2027-01-01",
          cobertura_centavos: 30_000_000n,
          premio_centavos: 85_000n,
          estado: i < 15 ? "ativo" : "a_vencer",
          criado_por: gestorId,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      if (i < 5) {
        await tx
          .insertInto("seguro_sinistros")
          .values({
            seguro_id: seg.id,
            numero: `SIN-${202600 + i}`,
            data_ocorrencia: "2026-05-10",
            descricao: "Infiltração na cobertura",
            valor_reclamado_centavos: 250_000n,
            valor_indenizado_centavos: i < 2 ? 220_000n : null,
            estado: i < 2 ? "liquidado" : "aberto",
            criado_por: gestorId,
          })
          .execute();
      }
    }

    for (let i = 0; i < 40; i += 1) {
      const comp = competencias[i % competencias.length]!;
      await tx
        .insertInto("tributos_imovel")
        .values({
          imovel_id: imoveisIds[i]!,
          tipo: i % 2 === 0 ? "iptu" : "condominio",
          exercicio: 2026,
          numero_cota: (i % 10) + 1,
          competencia: comp,
          valor_centavos: 32_000n,
          vencimento: dataCompetenciaDia(comp, 10),
          pago_em: i < 25 ? dataCompetenciaDia(comp, 10) : null,
          criado_por: financeiroId,
        })
        .execute();
    }

    for (let i = 0; i < 10; i += 1) {
      const ct = contratosSeed[i]!;
      await tx
        .insertInto("trocas_titularidade")
        .values({
          imovel_id: ct.imovelId,
          contrato_id: ct.id,
          concessionaria: i % 2 === 0 ? "luz" : "agua",
          protocolo: `PROT-${9000 + i}`,
          estado: i < 6 ? "concluida" : "em_andamento",
          criado_por: gestorId,
        })
        .execute();
    }

    // 8. Produtividade: Kanban (35 cards), Agenda (30 eventos), Notas (15 na árvore), Avisos (10)
    const quadro = await tx
      .insertInto("kanban_quadros")
      .values({
        nome: "Operação Imobiliária",
        tipo: "geral",
        imovel_id: null,
        criado_por: gestorId,
      })
      .returning("id")
      .executeTakeFirstOrThrow();

    const nomesColunas = ["A Fazer", "Em Andamento", "Aguardando", "Concluído"];
    const colunasIds: number[] = [];
    for (let c = 0; c < nomesColunas.length; c += 1) {
      const col = await tx
        .insertInto("kanban_colunas")
        .values({
          quadro_id: quadro.id,
          nome: nomesColunas[c]!,
          posicao: BigInt((c + 1) * 1000),
          regra: null,
        })
        .returning("id")
        .executeTakeFirstOrThrow();
      colunasIds.push(col.id);
    }

    const rotuloUrgente = await tx
      .insertInto("kanban_rotulos")
      .values({ quadro_id: quadro.id, nome: "Prioridade", cor: "#ef4444" })
      .returning("id")
      .executeTakeFirstOrThrow();

    for (let i = 0; i < 35; i += 1) {
      const card = await tx
        .insertInto("kanban_cards")
        .values({
          quadro_id: quadro.id,
          coluna_id: colunasIds[i % colunasIds.length]!,
          titulo: `Tarefa Operacional #${i + 1}`,
          descricao: "Acompanhamento de rotina da carteira.",
          responsavel_id: usuariosInseridos[i % usuariosInseridos.length]!.id,
          prazo: "2026-12-15",
          prioridade: i % 4 === 0 ? "alta" : "media",
          imovel_id: imoveisIds[i % imoveisIds.length]!,
          lead_id: leadsIds[i % leadsIds.length]!,
          contrato_id: contratosSeed[i % contratosSeed.length]!.id,
          posicao: BigInt((i + 1) * 1000),
          campos: {},
          criado_por: gestorId,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      if (i % 3 === 0) {
        await tx
          .insertInto("kanban_card_rotulos")
          .values({ card_id: card.id, rotulo_id: rotuloUrgente.id })
          .execute();
        await tx
          .insertInto("kanban_checklist")
          .values({
            card_id: card.id,
            texto: "Conferir documentação",
            feito: i % 2 === 0,
            posicao: 1000n,
          })
          .execute();
      }
    }

    for (let i = 0; i < 30; i += 1) {
      const inicio = new Date(Date.now() + (i - 10) * 86_400_000);
      const fim = new Date(inicio.getTime() + 3_600_000);
      const ev = await tx
        .insertInto("agenda_eventos")
        .values({
          usuario_id: usuariosInseridos[i % usuariosInseridos.length]!.id,
          titulo: `Compromisso Agenda #${i + 1}`,
          descricao: "Visita / vistoria agendada via seed",
          inicio,
          fim,
          dia_inteiro: false,
          visibilidade: "publico",
          visivel_perfis: [],
          imovel_id: imoveisIds[i % imoveisIds.length]!,
          lead_id: leadsIds[i % leadsIds.length]!,
          origem: i % 2 === 0 ? "visita" : "manual",
          criado_por: gestorId,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      await tx
        .insertInto("agenda_participantes")
        .values({ evento_id: ev.id, usuario_id: gestorId })
        .execute();
    }

    const notasRaizIds: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      const nota = await tx
        .insertInto("notas")
        .values({
          parent_id: null,
          titulo: `Pasta Base ${i + 1}`,
          conteudo: { texto: `Documentação raiz ${i + 1}` },
          favorita: i === 0,
          estado: "ativa",
          imovel_id: imoveisIds[i]!,
          posicao: BigInt((i + 1) * 1000),
          criado_por: gestorId,
        })
        .returning("id")
        .executeTakeFirstOrThrow();
      notasRaizIds.push(nota.id);
    }
    for (let i = 0; i < 10; i += 1) {
      const nota = await tx
        .insertInto("notas")
        .values({
          parent_id: notasRaizIds[i % notasRaizIds.length]!,
          titulo: `Subnota Operacional ${i + 1}`,
          conteudo: { texto: `Detalhes internos da subnota ${i + 1}` },
          favorita: false,
          estado: "ativa",
          imovel_id: imoveisIds[i]!,
          posicao: BigInt((i + 1) * 1000),
          criado_por: gestorId,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      await tx
        .insertInto("nota_versoes")
        .values({
          nota_id: nota.id,
          versao: 1,
          titulo: `Subnota Operacional ${i + 1}`,
          conteudo: { texto: `Detalhes internos da subnota ${i + 1}` },
          criado_por: gestorId,
        })
        .execute();
    }

    for (let i = 0; i < 10; i += 1) {
      await tx
        .insertInto("avisos")
        .values({
          usuario_id: gestorId,
          tipo: "vencimento",
          mensagem: `Aviso operacional #${i + 1} (seed)`,
          link: "/financeiro",
          origem_chave: `seed-aviso-${i + 1}`,
        })
        .execute();
    }

    await registrarEventoAuditoria(tx, {
      usuarioId: gestorId,
      acao: "criar",
      entidade: "seed",
      entidadeId: "massa_estresse",
      depois: { reset, contratos: contratosSeed.length, cobrancas: qtdCobrancas },
    });

    // Garante leitura de contagem sem warnings
    await sql`SELECT 1`.execute(tx);

    return {
      executado: true,
      usuarios: usuariosInseridos.length,
      pessoas:
        proprietariosIds.length +
        fiadoresIds.length +
        corretoresIds.length +
        fornecedoresIds.length +
        prestadoresIds.length +
        inquilinosIds.length,
      edificios: edificiosIds.length,
      imoveis: imoveisIds.length,
      placas: 30,
      contratos: contratosSeed.length,
      cobrancas: qtdCobrancas,
      baixas: qtdBaixas,
      repasses: qtdRepasses,
      despesas: qtdDespesas,
      razao: qtdRazao,
      leads: leadsIds.length,
      manutencoes: 25,
      vistorias: 25,
      seguros: 20,
      tributos: 40,
      kanbanCards: 35,
      agendaEventos: 30,
      notas: 15,
    };
  });
}

async function main(): Promise<void> {
  carregarEnv();
  verificarAmbienteNaoProducao(process.env.NODE_ENV);

  const reset = process.argv.includes("--reset");
  const { db, pool } = criarBanco(obterUrlBancoApp());

  try {
    try {
      await sql`SELECT 1`.execute(db);
    } catch (erro) {
      throw new Error(
        `Banco indisponível ou não migrado. Rode 'docker compose up -d && pnpm db:migrar'. Detalhe: ${(erro as Error).message}`,
      );
    }

    if (reset) {
      console.warn(
        "AVISO (--reset): tabelas append-only (razao, auditoria) são imutáveis e serão mantidas intactas; tabelas mutáveis serão limpas e repopuladas.",
      );
    }

    const resumo = await executarSeed(db, { reset });

    if (!resumo.executado) {
      console.log(
        "Seed já aplicado anteriormente (nenhum registro duplicado). Use 'pnpm seed -- --reset' para repopular tabelas mutáveis.",
      );
    } else {
      console.log("Seed concluído com sucesso:");
      console.log(
        `- Usuários: ${resumo.usuarios} | Pessoas: ${resumo.pessoas} | Edifícios: ${resumo.edificios} | Imóveis: ${resumo.imoveis} | Placas: ${resumo.placas}`,
      );
      console.log(
        `- Contratos: ${resumo.contratos} | Cobranças: ${resumo.cobrancas} | Baixas: ${resumo.baixas} | Repasses: ${resumo.repasses} | Despesas: ${resumo.despesas} | Razão: +${resumo.razao}`,
      );
      console.log(
        `- Leads: ${resumo.leads} | Manutenções: ${resumo.manutencoes} | Vistorias: ${resumo.vistorias} | Seguros: ${resumo.seguros} | Tributos: ${resumo.tributos}`,
      );
      console.log(
        `- Kanban cards: ${resumo.kanbanCards} | Agenda: ${resumo.agendaEventos} | Notas: ${resumo.notas}`,
      );
    }

    console.log(`\nCredenciais de teste (senha padrão: ${SENHA_SEED_PADRAO}):`);
    for (const email of EMAILS_SEED) {
      console.log(`- ${email}`);
    }
  } finally {
    await fecharPool(db, pool);
  }
}

const ehExecucaoDireta =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (ehExecucaoDireta) {
  await main();
}
