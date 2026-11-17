import { Inject, Injectable } from "@nestjs/common";
import {
  DominioErro,
  type ItemAtualizacaoConfigCadastroInput,
  type TipoRegistroConfigCadastro,
} from "@pinciara/shared";
import { type AtorAuditoria, AuditoriaService } from "../auditoria/auditoria.service.js";
import {
  type ConfiguracaoCadastroDto,
  ConfiguracoesCadastrosRepository,
} from "./configuracoes-cadastros.repository.js";

@Injectable()
export class ConfiguracoesCadastrosService {
  constructor(
    @Inject(ConfiguracoesCadastrosRepository)
    private readonly repo: ConfiguracoesCadastrosRepository,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  async listar(tipo?: TipoRegistroConfigCadastro): Promise<ConfiguracaoCadastroDto[]> {
    return this.repo.listar(tipo);
  }

  async atualizar(
    itens: readonly ItemAtualizacaoConfigCadastroInput[],
    ator: AtorAuditoria = {},
  ): Promise<ConfiguracaoCadastroDto[]> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const alteracoesAntes: ConfiguracaoCadastroDto[] = [];
      const alteracoesDepois: ConfiguracaoCadastroDto[] = [];

      for (const item of itens) {
        const atual = await this.repo.buscar(item.tipo_registro, item.campo, tx);
        if (!atual) {
          throw new DominioErro(
            "NAO_ENCONTRADO",
            `Campo de configuração '${item.tipo_registro}.${item.campo}' não encontrado`,
          );
        }

        if (atual.travado_prd && (!item.ativo || !item.obrigatorio)) {
          throw new DominioErro(
            "REGRA_NEGOCIO",
            `Campo '${item.campo}' de '${item.tipo_registro}' é obrigatório pelo PRD e permanece travado`,
          );
        }

        if (!item.ativo && item.obrigatorio) {
          throw new DominioErro(
            "VALIDACAO",
            `Campo '${item.campo}' não pode ser obrigatório enquanto estiver desligado`,
            { campos: { [item.campo]: "Campo inativo não pode ser obrigatório" } },
          );
        }

        const atualizado = await this.repo.atualizar(
          item.tipo_registro,
          item.campo,
          item.ativo,
          item.obrigatorio,
          tx,
        );
        if (atualizado) {
          alteracoesAntes.push(atual);
          alteracoesDepois.push(atualizado);
        }
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "configuracao_cadastros",
        entidadeId: null,
        antes: alteracoesAntes,
        depois: alteracoesDepois,
      });

      return this.repo.listar(undefined, tx);
    });
  }
}
