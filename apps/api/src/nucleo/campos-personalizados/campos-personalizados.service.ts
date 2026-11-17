import { Inject, Injectable } from "@nestjs/common";
import {
  type AtualizarCampoPersonalizadoInput,
  type CriarCampoPersonalizadoInput,
  DominioErro,
  type FiltroCamposPersonalizadosInput,
  type TipoRegistroCampo,
  validarValoresCamposPersonalizados,
  valorCompativelComTipoCampo,
} from "@pinciara/shared";
import { type AtorAuditoria, AuditoriaService } from "../auditoria/auditoria.service.js";
import {
  type CampoPersonalizadoDto,
  CamposPersonalizadosRepository,
} from "./campos-personalizados.repository.js";

@Injectable()
export class CamposPersonalizadosService {
  constructor(
    @Inject(CamposPersonalizadosRepository)
    private readonly repo: CamposPersonalizadosRepository,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  async listar(filtros: FiltroCamposPersonalizadosInput): Promise<CampoPersonalizadoDto[]> {
    return this.repo.listar({
      tipo: filtros.tipo,
      apenasAtivos: filtros.apenasAtivos,
    });
  }

  async criar(
    dados: CriarCampoPersonalizadoInput,
    ator: AtorAuditoria = {},
  ): Promise<CampoPersonalizadoDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const existente = await this.repo.buscarPorChave(dados.tipo_registro, dados.chave, tx);
      if (existente) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          `Já existe campo personalizado com a chave '${dados.chave}' para ${dados.tipo_registro}`,
        );
      }

      const inserido = await this.repo.inserir(
        {
          tipo_registro: dados.tipo_registro,
          chave: dados.chave,
          rotulo: dados.rotulo,
          tipo_campo: dados.tipo_campo,
          opcoes: dados.opcoes,
          obrigatorio: dados.obrigatorio,
        },
        tx,
      );

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "campo_personalizado",
        entidadeId: inserido.id,
        antes: null,
        depois: inserido,
      });

      return inserido;
    });
  }

  async atualizar(
    id: number,
    dados: AtualizarCampoPersonalizadoInput,
    ator: AtorAuditoria = {},
  ): Promise<CampoPersonalizadoDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Campo personalizado não encontrado");
      }

      const novoTipo = dados.tipo_campo ?? atual.tipo_campo;
      const novasOpcoes =
        novoTipo === "selecao" ? (dados.opcoes !== undefined ? dados.opcoes : atual.opcoes) : null;

      if (novoTipo === "selecao" && (!novasOpcoes || novasOpcoes.length === 0)) {
        throw new DominioErro("VALIDACAO", "Campos do tipo seleção exigem ao menos uma opção", {
          campos: { opcoes: "Informe ao menos uma opção" },
        });
      }

      if (dados.tipo_campo !== undefined && dados.tipo_campo !== atual.tipo_campo) {
        const valoresGravados = await this.repo.listarValoresGravados(
          atual.tipo_registro,
          atual.chave,
          tx,
        );
        const incompativel = valoresGravados.some(
          (v) => !valorCompativelComTipoCampo(novoTipo, v, novasOpcoes),
        );
        if (incompativel) {
          throw new DominioErro(
            "REGRA_NEGOCIO",
            "Não é possível alterar o tipo: há registros gravados com valores incompatíveis",
          );
        }
      }

      const alterado = await this.repo.atualizar(
        id,
        {
          ...(dados.rotulo !== undefined ? { rotulo: dados.rotulo } : {}),
          ...(dados.tipo_campo !== undefined ? { tipo_campo: dados.tipo_campo } : {}),
          ...(novoTipo === "selecao"
            ? dados.opcoes !== undefined
              ? { opcoes: novasOpcoes }
              : {}
            : dados.tipo_campo !== undefined || dados.opcoes !== undefined
              ? { opcoes: null }
              : {}),
          ...(dados.obrigatorio !== undefined ? { obrigatorio: dados.obrigatorio } : {}),
          ...(dados.ativo !== undefined ? { ativo: dados.ativo } : {}),
        },
        tx,
      );

      if (!alterado) {
        throw new DominioErro("NAO_ENCONTRADO", "Campo personalizado não encontrado");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "campo_personalizado",
        entidadeId: id,
        antes: atual,
        depois: alterado,
      });

      return alterado;
    });
  }

  async validarValores(
    tipoRegistro: TipoRegistroCampo,
    valoresEntrada: Record<string, unknown>,
    valoresExistentes: Record<string, unknown> = {},
  ): Promise<Record<string, unknown>> {
    const definicoes = await this.repo.listar({ tipo: tipoRegistro });
    return validarValoresCamposPersonalizados(definicoes, valoresEntrada, valoresExistentes);
  }
}
