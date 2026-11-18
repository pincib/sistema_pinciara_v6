import { Inject, Injectable } from "@nestjs/common";
import {
  type AcaoPermissaoSistema,
  DominioErro,
  type ExportacaoQueryInput,
  type FormatoExportacao,
  type ListagemExportacao,
  type PerfilUsuario,
} from "@pinciara/shared";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";
import { AuditoriaService } from "../auditoria/auditoria.service.js";
import type { ContextoBuscaUsuario } from "../busca/busca.service.js";
import { ModulosRegistryService } from "../modulos.registry.js";
import { PermissoesService } from "../perfis/permissoes.service.js";
import {
  type ColunaExportacao,
  gerarCsvExportacao,
  gerarPdfExportacao,
  gerarXlsxExportacao,
} from "./formatadores-exportacao.js";

export interface ProvedorExportacao {
  listagem: ListagemExportacao;
  modulo: string;
  acao: AcaoPermissaoSistema;
  titulo: string;
  colunas: ColunaExportacao[];
  consultarLinhas(
    filtros: ExportacaoQueryInput,
    ctx: ContextoBuscaUsuario,
  ): Promise<Array<Record<string, unknown>>>;
}

interface DefinicaoFallbackExportacao {
  modulo: string;
  acao: AcaoPermissaoSistema;
  titulo: string;
  colunas: ColunaExportacao[];
}

const DEFINICOES_PADRAO: Record<ListagemExportacao, DefinicaoFallbackExportacao> = {
  imoveis: {
    modulo: "cadastros",
    acao: "ler",
    titulo: "Imóveis",
    colunas: [
      { chave: "codigo", titulo: "Código" },
      { chave: "tipo_imovel", titulo: "Tipo" },
      { chave: "logradouro", titulo: "Logradouro" },
      { chave: "numero", titulo: "Número" },
      { chave: "cidade", titulo: "Cidade" },
      { chave: "pretensao", titulo: "Pretensão" },
      { chave: "locado", titulo: "Locado", tipo: "booleano" },
      { chave: "pendente", titulo: "Pendente", tipo: "booleano" },
    ],
  },
  pessoas: {
    modulo: "cadastros",
    acao: "ler",
    titulo: "Pessoas",
    colunas: [
      { chave: "codigo", titulo: "Código" },
      { chave: "tipo_pessoa", titulo: "Tipo" },
      { chave: "nome", titulo: "Nome" },
      { chave: "cpf_cnpj_mascarado", titulo: "CPF/CNPJ (mascarado)" },
      { chave: "papel_principal", titulo: "Papel principal" },
      { chave: "email", titulo: "E-mail" },
      { chave: "pendente", titulo: "Pendente", tipo: "booleano" },
    ],
  },
  contratos: {
    modulo: "contratos",
    acao: "ler",
    titulo: "Contratos",
    colunas: [
      { chave: "codigo", titulo: "Código" },
      { chave: "status", titulo: "Status" },
      { chave: "aluguel_centavos", titulo: "Aluguel", tipo: "dinheiro" },
      { chave: "inicio", titulo: "Início", tipo: "data" },
      { chave: "fim", titulo: "Fim", tipo: "data" },
    ],
  },
  leads: {
    modulo: "comercial",
    acao: "ler",
    titulo: "Leads",
    colunas: [
      { chave: "codigo", titulo: "Código" },
      { chave: "nome", titulo: "Nome" },
      { chave: "etapa", titulo: "Etapa" },
      { chave: "criado_em", titulo: "Criado em", tipo: "data" },
    ],
  },
  manutencoes: {
    modulo: "operacoes",
    acao: "ler",
    titulo: "Manutenções",
    colunas: [
      { chave: "codigo", titulo: "Código" },
      { chave: "categoria", titulo: "Categoria" },
      { chave: "descricao", titulo: "Descrição" },
      { chave: "prioridade", titulo: "Prioridade" },
      { chave: "responsavel_custo", titulo: "Responsável" },
      { chave: "estado", titulo: "Estado" },
      { chave: "recorrente", titulo: "Recorrente", tipo: "booleano" },
    ],
  },
  cobrancas: {
    modulo: "financeiro",
    acao: "ler",
    titulo: "Cobranças",
    colunas: [
      { chave: "competencia", titulo: "Competência" },
      { chave: "status", titulo: "Status" },
      { chave: "vencimento", titulo: "Vencimento", tipo: "data" },
      { chave: "valor_centavos", titulo: "Valor", tipo: "dinheiro" },
    ],
  },
  repasses: {
    modulo: "financeiro",
    acao: "ler",
    titulo: "Repasses",
    colunas: [
      { chave: "competencia", titulo: "Competência" },
      { chave: "status", titulo: "Status" },
      { chave: "valor_liquido_centavos", titulo: "Valor líquido", tipo: "dinheiro" },
    ],
  },
  razao: {
    modulo: "financeiro",
    acao: "ler",
    titulo: "Razão contábil",
    colunas: [
      { chave: "id", titulo: "Lançamento" },
      { chave: "tipo", titulo: "Tipo" },
      { chave: "descricao", titulo: "Descrição" },
      { chave: "valor_centavos", titulo: "Valor", tipo: "dinheiro" },
      { chave: "criado_em", titulo: "Data", tipo: "data" },
    ],
  },
};

const CONTENT_TYPES: Record<FormatoExportacao, string> = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
  csv: "text/csv; charset=utf-8",
};

@Injectable()
export class ExportacoesService {
  private readonly provedores = new Map<ListagemExportacao, ProvedorExportacao>();

  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(PermissoesService) private readonly permissoes: PermissoesService,
    @Inject(ModulosRegistryService) private readonly modulos: ModulosRegistryService,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  registrarProvedor(provedor: ProvedorExportacao): void {
    this.provedores.set(provedor.listagem, provedor);
  }

  async exportar(
    listagem: ListagemExportacao,
    query: ExportacaoQueryInput,
    usuario: { id: number; perfil: PerfilUsuario; ip?: string | null },
  ): Promise<{
    buffer: Buffer;
    contentType: string;
    nomeArquivo: string;
  }> {
    const provedor = this.provedores.get(listagem);
    const desc = provedor ?? DEFINICOES_PADRAO[listagem];

    const permitido = await this.permissoes.temPermissao(usuario.perfil, desc.modulo, desc.acao);
    if (!permitido) {
      throw new DominioErro("SEM_PERMISSAO", "Permissão insuficiente para exportar esta listagem");
    }

    const modulos = await this.modulos.listar();
    const infoModulo = modulos.find((m) => m.nome === desc.modulo);
    if (infoModulo && !infoModulo.ativo) {
      throw new DominioErro("SEM_PERMISSAO", `Módulo '${desc.modulo}' encontra-se desativado`);
    }

    const linhas = provedor
      ? await provedor.consultarLinhas(query, { usuarioId: usuario.id, perfil: usuario.perfil })
      : [];

    let buffer: Buffer;
    if (query.formato === "csv") {
      buffer = gerarCsvExportacao(desc.colunas, linhas);
    } else if (query.formato === "xlsx") {
      buffer = await gerarXlsxExportacao(desc.titulo, desc.colunas, linhas);
    } else {
      buffer = await gerarPdfExportacao(desc.titulo, desc.colunas, linhas);
    }

    if (this.db) {
      await this.db.transaction().execute(async (tx) => {
        await this.auditoria.registrar(tx, {
          usuarioId: usuario.id,
          ip: usuario.ip ?? null,
          acao: "exportar",
          entidade: "exportacao",
          entidadeId: listagem,
          antes: null,
          depois: {
            listagem,
            formato: query.formato,
            total_registros: linhas.length,
          },
        });
      });
    }

    return {
      buffer,
      contentType: CONTENT_TYPES[query.formato],
      nomeArquivo: `${listagem}.${query.formato}`,
    };
  }

  async tabelaExiste(nome: string): Promise<boolean> {
    if (!this.db) return false;
    const res = await sql<{ reg: string | null }>`
      SELECT to_regclass(${`public.${nome}`})::text AS reg
    `.execute(this.db);
    return res.rows[0]?.reg !== null;
  }
}
