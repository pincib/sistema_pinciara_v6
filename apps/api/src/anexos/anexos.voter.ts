import { Inject, Injectable } from "@nestjs/common";
import {
  type AcaoPermissaoSistema,
  DominioErro,
  type EntidadeAnexo,
  type PerfilUsuario,
} from "@pinciara/shared";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { ModulosRegistryService } from "../nucleo/modulos.registry.js";
import { PermissoesService } from "../nucleo/perfis/permissoes.service.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";

const MAPA_MODULO_ENTIDADE: Record<EntidadeAnexo, { modulo: string; tabela: string }> = {
  imovel: { modulo: "cadastros", tabela: "imoveis" },
  pessoa: { modulo: "cadastros", tabela: "pessoas" },
  iptu: { modulo: "operacoes", tabela: "tributos" },
  funesbom: { modulo: "operacoes", tabela: "tributos" },
  placa: { modulo: "placas", tabela: "placas" },
  contrato: { modulo: "contratos", tabela: "contratos" },
  despesa: { modulo: "financeiro", tabela: "despesas" },
  lead: { modulo: "comercial", tabela: "leads" },
  vistoria: { modulo: "operacoes", tabela: "vistorias" },
  manutencao: { modulo: "operacoes", tabela: "manutencoes" },
  nota: { modulo: "produtividade", tabela: "notas" },
  tabela_livre: { modulo: "produtividade", tabela: "tabelas_livres" },
  kanban_card: { modulo: "produtividade", tabela: "kanban_cards" },
};

@Injectable()
export class AnexosVoterService {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null,
    @Inject(PermissoesService) private readonly permissoes: PermissoesService,
    @Inject(ModulosRegistryService) private readonly modulos: ModulosRegistryService,
  ) {}

  async exigirAcessoEntidadeDona(entrada: {
    entidadeTipo: EntidadeAnexo;
    entidadeId: number;
    acao: AcaoPermissaoSistema;
    usuarioId: number;
    perfil: PerfilUsuario;
    verificarExistenciaEntidade?: boolean;
  }): Promise<void> {
    const regra = MAPA_MODULO_ENTIDADE[entrada.entidadeTipo];
    const moduloAtivo = await this.modulos.estaAtivo(regra.modulo);
    if (!moduloAtivo) {
      throw new DominioErro("NAO_ENCONTRADO", "Módulo dono do anexo está desligado");
    }

    const permitido = await this.permissoes.temPermissao(
      entrada.perfil,
      regra.modulo,
      entrada.acao,
    );
    if (!permitido) {
      throw new DominioErro(
        "SEM_PERMISSAO",
        `Sem permissão (${regra.modulo}.${entrada.acao}) para acessar anexo desta entidade`,
      );
    }

    if (!this.db) {
      if (entrada.verificarExistenciaEntidade) {
        throw new DominioErro("ERRO_INTERNO", "Banco de dados não configurado");
      }
      return;
    }

    if (entrada.verificarExistenciaEntidade) {
      const colunas = entrada.entidadeTipo === "lead" ? sql.raw("id, corretor_id") : sql.raw("id");
      const filtroTipoTributo =
        entrada.entidadeTipo === "iptu" || entrada.entidadeTipo === "funesbom"
          ? sql` AND tipo = ${entrada.entidadeTipo}`
          : sql``;
      const registro = await sql<{ id: number; corretor_id?: number | null }>`
        SELECT ${colunas} FROM ${sql.table(`public.${regra.tabela}`)}
        WHERE id = ${entrada.entidadeId} AND deletado_em IS NULL${filtroTipoTributo}
      `.execute(this.db);
      const row = registro.rows[0];
      if (!row) {
        throw new DominioErro("NAO_ENCONTRADO", "Entidade dona do anexo não encontrada");
      }

      if (
        entrada.entidadeTipo === "lead" &&
        entrada.acao !== "ler" &&
        entrada.perfil !== "gestor" &&
        row.corretor_id !== undefined &&
        row.corretor_id !== null
      ) {
        const podeGerenciarComercial = await this.permissoes.temPermissao(
          entrada.perfil,
          "comercial",
          "gerenciar",
        );
        if (!podeGerenciarComercial) {
          const vinculo = await this.db
            .selectFrom("pessoas as p")
            .innerJoin("pessoa_papeis as pp", "pp.pessoa_id", "p.id")
            .innerJoin("pessoa_corretor as pc", "pc.pessoa_id", "p.id")
            .select("p.id")
            .where("p.id", "=", row.corretor_id)
            .where("pp.papel", "=", "corretor")
            .where("p.deletado_em", "is", null)
            .where("pc.usuario_id", "=", entrada.usuarioId)
            .executeTakeFirst();

          if (!vinculo) {
            throw new DominioErro(
              "SEM_PERMISSAO",
              "Apenas o corretor responsável ou gestor pode alterar anexos deste lead",
            );
          }
        }
      }
    }
  }

  obterModuloDaEntidade(entidadeTipo: EntidadeAnexo): string {
    return MAPA_MODULO_ENTIDADE[entidadeTipo].modulo;
  }
}
