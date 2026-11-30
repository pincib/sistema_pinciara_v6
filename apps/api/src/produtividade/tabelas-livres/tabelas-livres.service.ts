import { Inject, Injectable } from "@nestjs/common";
import {
  type AtualizarEsquemaTabelaLivreInput,
  type AtualizarLinhaTabelaLivreInput,
  type AtualizarTabelaLivreInput,
  type ColunaTabelaLivreInput,
  type CriarLinhaTabelaLivreInput,
  type CriarTabelaLivreInput,
  DominioErro,
  type ImportarTabelaLivreCsvInput,
  type PerfilUsuario,
} from "@pinciara/shared";
import { sql } from "kysely";
import type { ColunaTabelaLivreEsquema } from "../../../db/types.js";
import { parsearCsvImportacao } from "../../cadastros/importacoes/csv-parser.js";
import type { AtorComercial } from "../../comercial/lead.policy.js";
import { AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import {
  type ColunaExportacao,
  gerarCsvExportacao,
} from "../../nucleo/exportacoes/formatadores-exportacao.js";
import { PermissoesService } from "../../nucleo/perfis/permissoes.service.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import { marcarComoDeletado } from "../../shared-kernel/soft-delete.js";
import {
  coercerValorColunaTabelaLivre,
  validarDadosLinhaTabelaLivre,
} from "./tabelas-livres.coercer.js";
import {
  type TabelaLivreDto,
  type TabelaLivreLinhaDto,
  TabelasLivresRepository,
} from "./tabelas-livres.repository.js";

export interface RejeicaoCsvTabelaLivre {
  linha: number;
  coluna?: string | undefined;
  motivo: string;
}

@Injectable()
export class TabelasLivresService {
  constructor(
    @Inject(TabelasLivresRepository) private readonly repo: TabelasLivresRepository,
    @Inject(PermissoesService) private readonly permissoes: PermissoesService,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
  ) {}

  async listar() {
    return this.repo.listar();
  }

  async buscarPorId(id: number): Promise<TabelaLivreDto> {
    const tabela = await this.repo.buscarPorId(id);
    if (!tabela) {
      throw new DominioErro("NAO_ENCONTRADO", "Tabela livre não encontrada");
    }
    return tabela;
  }

  async criar(dados: CriarTabelaLivreInput, ator: AtorComercial = {}): Promise<TabelaLivreDto> {
    const db = this.repo.exigirBanco();
    const idsColunas = dados.esquema.map((c) => c.id);
    if (new Set(idsColunas).size !== idsColunas.length) {
      throw new DominioErro("VALIDACAO", "IDs das colunas devem ser únicos");
    }

    return db.transaction().execute(async (tx) => {
      if (dados.imovel_id) {
        const imovel = await tx
          .selectFrom("imoveis")
          .select("id")
          .where("id", "=", dados.imovel_id)
          .where("deletado_em", "is", null)
          .executeTakeFirst();
        if (!imovel) {
          throw new DominioErro("NAO_ENCONTRADO", "Imóvel não encontrado");
        }
      }

      const esquemaJson: ColunaTabelaLivreEsquema[] = dados.esquema.map((c) => ({
        id: c.id,
        nome: c.nome,
        tipo: c.tipo,
        opcoes: c.opcoes,
        ativa: true,
      }));

      const inserida = await tx
        .insertInto("tabelas_livres")
        .values({
          nome: dados.nome,
          esquema: sql`${JSON.stringify(esquemaJson)}::jsonb`,
          imovel_id: dados.imovel_id ?? null,
          criado_por: ator.usuarioId ?? null,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      const dto = await this.repo.buscarPorId(inserida.id, tx);
      if (!dto) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao carregar tabela criada");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "tabela_livre",
        entidadeId: String(dto.id),
        depois: { nome: dto.nome, colunas: dto.colunas_ativas.length },
      });

      return dto;
    });
  }

  async atualizar(
    id: number,
    dados: AtualizarTabelaLivreInput,
    ator: AtorComercial = {},
  ): Promise<TabelaLivreDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Tabela livre não encontrada");
      }

      await tx
        .updateTable("tabelas_livres")
        .set({
          ...(dados.nome !== undefined ? { nome: dados.nome } : {}),
          ...(dados.imovel_id !== undefined ? { imovel_id: dados.imovel_id } : {}),
          atualizado_em: agora,
        })
        .where("id", "=", id)
        .execute();

      const dto = await this.repo.buscarPorId(id, tx);
      if (!dto) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao recarregar tabela livre");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "tabela_livre",
        entidadeId: String(id),
        antes: { nome: atual.nome },
        depois: { nome: dto.nome },
      });

      return dto;
    });
  }

  async remover(id: number, ator: AtorComercial = {}): Promise<void> {
    const db = this.repo.exigirBanco();
    await db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Tabela livre não encontrada");
      }
      await marcarComoDeletado(tx, "tabelas_livres", id);
      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "apagar",
        entidade: "tabela_livre",
        entidadeId: String(id),
        antes: { nome: atual.nome },
      });
    });
  }

  async atualizarEsquema(
    id: number,
    dados: AtualizarEsquemaTabelaLivreInput,
    usuario: { id: number; perfil: PerfilUsuario; ip?: string | null },
  ): Promise<TabelaLivreDto> {
    if (dados.purgar_removidas) {
      const podeGerenciar = await this.permissoes.temPermissao(
        usuario.perfil,
        "produtividade",
        "gerenciar",
      );
      if (!podeGerenciar) {
        throw new DominioErro(
          "SEM_PERMISSAO",
          "Purgar dados de colunas removidas exige permissão de gerência",
        );
      }
    }

    const idsUnicos = new Set(dados.esquema.map((c) => c.id));
    if (idsUnicos.size !== dados.esquema.length) {
      throw new DominioErro("VALIDACAO", "IDs das colunas devem ser únicos");
    }

    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Tabela livre não encontrada");
      }

      const novasAtivas: ColunaTabelaLivreEsquema[] = dados.esquema.map((c) => ({
        id: c.id,
        nome: c.nome,
        tipo: c.tipo,
        opcoes: c.opcoes,
        ativa: c.ativa,
      }));
      const idsNoNovo = new Set(novasAtivas.map((c) => c.id));

      const preservadasComoRemovidas: ColunaTabelaLivreEsquema[] = dados.purgar_removidas
        ? []
        : atual.esquema
            .filter((ant) => !idsNoNovo.has(ant.id))
            .map((ant) => ({ ...ant, ativa: false }));

      const esquemaFinal = [...novasAtivas, ...preservadasComoRemovidas];

      await tx
        .updateTable("tabelas_livres")
        .set({
          esquema: sql`${JSON.stringify(esquemaFinal)}::jsonb`,
          atualizado_em: agora,
        })
        .where("id", "=", id)
        .execute();

      if (dados.purgar_removidas) {
        const idsPreservados = new Set(esquemaFinal.filter((c) => c.ativa).map((c) => c.id));
        const linhas = await tx
          .selectFrom("tabela_livre_linhas")
          .select(["id", "dados"])
          .where("tabela_id", "=", id)
          .execute();
        for (const linha of linhas) {
          const filtrado: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(linha.dados ?? {})) {
            if (idsPreservados.has(k)) {
              filtrado[k] = v;
            }
          }
          await tx
            .updateTable("tabela_livre_linhas")
            .set({ dados: sql`${JSON.stringify(filtrado)}::jsonb`, atualizado_em: agora })
            .where("id", "=", linha.id)
            .execute();
        }
      }

      const dto = await this.repo.buscarPorId(id, tx);
      if (!dto) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao recarregar tabela");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: usuario.id,
        ip: usuario.ip ?? null,
        acao: "alterar",
        entidade: "tabela_livre",
        entidadeId: String(id),
        depois: {
          ativas: dto.colunas_ativas.length,
          removidas: dto.colunas_removidas.length,
          purgadas: dados.purgar_removidas,
        },
      });

      return dto;
    });
  }

  async listarLinhas(tabelaId: number) {
    const tabela = await this.buscarPorId(tabelaId);
    const dados = await this.repo.listarLinhas(tabelaId);
    return {
      tabela_id: tabela.id,
      colunas_ativas: tabela.colunas_ativas,
      colunas_removidas: tabela.colunas_removidas,
      dados,
      total: dados.length,
    };
  }

  async criarLinha(
    tabelaId: number,
    input: CriarLinhaTabelaLivreInput,
    ator: AtorComercial = {},
  ): Promise<TabelaLivreLinhaDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const tabela = await this.repo.buscarPorId(tabelaId, tx);
      if (!tabela) {
        throw new DominioErro("NAO_ENCONTRADO", "Tabela livre não encontrada");
      }

      const validado = validarDadosLinhaTabelaLivre(tabela.colunas_ativas, input.dados, "json");
      const linha = await tx
        .insertInto("tabela_livre_linhas")
        .values({
          tabela_id: tabelaId,
          dados: sql`${JSON.stringify(validado)}::jsonb`,
          criado_por: ator.usuarioId ?? null,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      return {
        id: linha.id,
        tabela_id: linha.tabela_id,
        dados: linha.dados ?? {},
        versao: linha.versao,
        criado_por: linha.criado_por,
        criado_em: linha.criado_em.toISOString(),
        atualizado_em: linha.atualizado_em.toISOString(),
      };
    });
  }

  async atualizarLinha(
    tabelaId: number,
    linhaId: number,
    input: AtualizarLinhaTabelaLivreInput,
    _ator: AtorComercial = {},
  ): Promise<TabelaLivreLinhaDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const tabela = await this.repo.buscarPorId(tabelaId, tx);
      if (!tabela) {
        throw new DominioErro("NAO_ENCONTRADO", "Tabela livre não encontrada");
      }

      const atual = await tx
        .selectFrom("tabela_livre_linhas")
        .selectAll()
        .where("id", "=", linhaId)
        .where("tabela_id", "=", tabelaId)
        .forUpdate()
        .executeTakeFirst();
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Linha da tabela livre não encontrada");
      }

      const validadoAtivas = validarDadosLinhaTabelaLivre(
        tabela.colunas_ativas,
        input.dados,
        "json",
      );
      const idsAtivas = new Set(tabela.colunas_ativas.map((c) => c.id));
      const preservadas: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(atual.dados ?? {})) {
        if (!idsAtivas.has(k)) {
          preservadas[k] = v;
        }
      }
      const dadosCombinados = { ...preservadas, ...validadoAtivas };

      const atualizada = await tx
        .updateTable("tabela_livre_linhas")
        .set({
          dados: sql`${JSON.stringify(dadosCombinados)}::jsonb`,
          atualizado_em: agora,
        })
        .where("id", "=", linhaId)
        .where("versao", "=", input.versao)
        .returningAll()
        .executeTakeFirst();

      if (!atualizada) {
        throw new DominioErro("CONFLITO_VERSAO", "Linha alterada por outro usuário");
      }

      return {
        id: atualizada.id,
        tabela_id: atualizada.tabela_id,
        dados: atualizada.dados ?? {},
        versao: atualizada.versao,
        criado_por: atualizada.criado_por,
        criado_em: atualizada.criado_em.toISOString(),
        atualizado_em: atualizada.atualizado_em.toISOString(),
      };
    });
  }

  async removerLinha(tabelaId: number, linhaId: number): Promise<void> {
    const db = this.repo.exigirBanco();
    const res = await db
      .deleteFrom("tabela_livre_linhas")
      .where("id", "=", linhaId)
      .where("tabela_id", "=", tabelaId)
      .returning("id")
      .executeTakeFirst();
    if (!res) {
      throw new DominioErro("NAO_ENCONTRADO", "Linha da tabela livre não encontrada");
    }
  }

  private analisarImportacaoCsv(
    tabela: TabelaLivreDto,
    conteudoCsv: string,
    separador?: ";" | ",",
  ): {
    linhasValidas: Record<string, unknown>[];
    rejeicoes: RejeicaoCsvTabelaLivre[];
    totalLinhas: number;
  } {
    const parseado = parsearCsvImportacao(conteudoCsv, separador);
    const mapaCabecalho = new Map<string, ColunaTabelaLivreInput>();
    for (const col of tabela.colunas_ativas) {
      mapaCabecalho.set(col.id.toLowerCase(), col);
      mapaCabecalho.set(col.nome.trim().toLowerCase(), col);
    }

    const linhasValidas: Record<string, unknown>[] = [];
    const rejeicoes: RejeicaoCsvTabelaLivre[] = [];

    for (let i = 0; i < parseado.linhas.length; i += 1) {
      const linhaNum = i + 2;
      const bruta = parseado.linhas[i] ?? {};
      const objetoLinha: Record<string, unknown> = {};
      let erroNaLinha = false;

      for (const [cab, val] of Object.entries(bruta)) {
        const col = mapaCabecalho.get(cab.trim().toLowerCase());
        if (!col) {
          continue;
        }
        try {
          objetoLinha[col.id] = coercerValorColunaTabelaLivre(col, val, "csv");
        } catch (err) {
          rejeicoes.push({
            linha: linhaNum,
            coluna: col.nome,
            motivo: err instanceof Error ? err.message : "Valor inválido",
          });
          erroNaLinha = true;
          break;
        }
      }

      if (!erroNaLinha) {
        linhasValidas.push(objetoLinha);
      }
    }

    return {
      linhasValidas,
      rejeicoes,
      totalLinhas: parseado.linhas.length,
    };
  }

  async previaImportacaoCsv(tabelaId: number, input: ImportarTabelaLivreCsvInput) {
    const tabela = await this.buscarPorId(tabelaId);
    const analise = this.analisarImportacaoCsv(tabela, input.conteudo_csv, input.separador);
    return {
      total_linhas: analise.totalLinhas,
      validas: analise.linhasValidas.length,
      rejeicoes: analise.rejeicoes.slice(0, 200),
      previa_linhas: analise.linhasValidas.slice(0, 200),
    };
  }

  async gravarImportacaoCsv(
    tabelaId: number,
    input: ImportarTabelaLivreCsvInput,
    ator: AtorComercial = {},
  ) {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const tabela = await this.repo.buscarPorId(tabelaId, tx);
      if (!tabela) {
        throw new DominioErro("NAO_ENCONTRADO", "Tabela livre não encontrada");
      }

      const analise = this.analisarImportacaoCsv(tabela, input.conteudo_csv, input.separador);
      const TAMANHO_LOTE = 500;
      for (let i = 0; i < analise.linhasValidas.length; i += TAMANHO_LOTE) {
        const fatia = analise.linhasValidas.slice(i, i + TAMANHO_LOTE);
        await tx
          .insertInto("tabela_livre_linhas")
          .values(
            fatia.map((dadosLinha) => ({
              tabela_id: tabelaId,
              dados: sql`${JSON.stringify(dadosLinha)}::jsonb`,
              criado_por: ator.usuarioId ?? null,
            })),
          )
          .execute();
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "tabela_livre",
        entidadeId: String(tabelaId),
        depois: {
          importacao_csv: true,
          gravadas: analise.linhasValidas.length,
          rejeicoes: analise.rejeicoes.length,
        },
      });

      return {
        total_linhas: analise.totalLinhas,
        gravadas: analise.linhasValidas.length,
        rejeicoes: analise.rejeicoes,
      };
    });
  }

  async exportarCsv(tabelaId: number): Promise<Buffer> {
    const tabela = await this.buscarPorId(tabelaId);
    const linhas = await this.repo.listarLinhas(tabelaId);

    const colunas: ColunaExportacao[] = tabela.colunas_ativas.map((c) => ({
      chave: c.id,
      titulo: c.nome,
      tipo: c.tipo === "dinheiro" ? "dinheiro" : c.tipo === "booleano" ? "booleano" : "texto",
    }));

    return gerarCsvExportacao(
      colunas,
      linhas.map((l) => l.dados),
    );
  }
}
