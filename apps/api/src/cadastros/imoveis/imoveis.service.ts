import { Inject, Injectable } from "@nestjs/common";
import {
  type AtualizarImovelInput,
  type CriarImovelInput,
  cotasSomamCemPorCento,
  DominioErro,
  type FiltroImoveisInput,
  PREFIXO_POR_TIPO_IMOVEL,
} from "@pinciara/shared";
import { type AtorAuditoria, AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { CamposPersonalizadosService } from "../../nucleo/campos-personalizados/campos-personalizados.service.js";
import { gerarProximoCodigo } from "../../shared-kernel/sequencias.js";
import { ImoveisRepository, type ImovelDto } from "./imoveis.repository.js";

@Injectable()
export class ImoveisService {
  constructor(
    @Inject(ImoveisRepository) private readonly repo: ImoveisRepository,
    @Inject(CamposPersonalizadosService)
    private readonly camposService: CamposPersonalizadosService,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  async listar(filtros: FiltroImoveisInput) {
    return this.repo.listar(filtros);
  }

  async buscarPorId(id: number, opcoes: { incluirZeros?: boolean } = {}): Promise<ImovelDto> {
    const imovel = await this.repo.buscarPorId(id, undefined, {
      omitirVagasZero: !opcoes.incluirZeros,
    });
    if (!imovel) {
      throw new DominioErro("NAO_ENCONTRADO", "Imóvel não encontrado");
    }
    return imovel;
  }

  async criar(dados: CriarImovelInput, ator: AtorAuditoria = {}): Promise<ImovelDto> {
    if (dados.proprietarios && dados.proprietarios.length > 0) {
      const cotas = dados.proprietarios.map((p) => p.cota_pb);
      if (!cotasSomamCemPorCento(cotas)) {
        throw new DominioErro("REGRA_NEGOCIO", "COTAS_NAO_SOMAM_100");
      }
    }

    const camposValidados = await this.camposService.validarValores("imovel", dados.campos);
    const db = this.repo.exigirBanco();

    return db.transaction().execute(async (tx) => {
      if (dados.edificio_id !== undefined && dados.edificio_id !== null) {
        const existeEd = await this.repo.edificioExiste(dados.edificio_id, tx);
        if (!existeEd) {
          throw new DominioErro("NAO_ENCONTRADO", "Edifício não encontrado");
        }
      }

      if (dados.tipos_piso_ids.length > 0) {
        const unicos = new Set(dados.tipos_piso_ids).size;
        const validos = await this.repo.contarTiposPisoValidos(dados.tipos_piso_ids, tx);
        if (validos !== unicos) {
          throw new DominioErro("VALIDACAO", "Tipo de piso inválido", {
            campos: { tipos_piso_ids: "Informe tipos de piso válidos" },
          });
        }
      }

      const prefixo = PREFIXO_POR_TIPO_IMOVEL[dados.tipo_imovel];
      const codigo = await gerarProximoCodigo(tx, prefixo);

      const criado = await this.repo.inserir(
        {
          ...dados,
          codigo,
          criadoPor: ator.usuarioId ?? null,
        },
        camposValidados,
        tx,
      );

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "imovel",
        entidadeId: criado.id,
        antes: null,
        depois: criado,
      });

      return criado;
    });
  }

  async atualizar(
    id: number,
    dados: AtualizarImovelInput,
    ator: AtorAuditoria = {},
  ): Promise<ImovelDto> {
    const db = this.repo.exigirBanco();
    const atual = await this.repo.buscarPorId(id, undefined, { omitirVagasZero: false });
    if (!atual) {
      throw new DominioErro("NAO_ENCONTRADO", "Imóvel não encontrado");
    }

    const camposValidados =
      dados.campos !== undefined
        ? await this.camposService.validarValores("imovel", dados.campos, atual.campos)
        : undefined;

    return db.transaction().execute(async (tx) => {
      if (dados.edificio_id !== undefined && dados.edificio_id !== null) {
        const existeEd = await this.repo.edificioExiste(dados.edificio_id, tx);
        if (!existeEd) {
          throw new DominioErro("NAO_ENCONTRADO", "Edifício não encontrado");
        }
      }

      if (dados.tipos_piso_ids !== undefined && dados.tipos_piso_ids.length > 0) {
        const unicos = new Set(dados.tipos_piso_ids).size;
        const validos = await this.repo.contarTiposPisoValidos(dados.tipos_piso_ids, tx);
        if (validos !== unicos) {
          throw new DominioErro("VALIDACAO", "Tipo de piso inválido", {
            campos: { tipos_piso_ids: "Informe tipos de piso válidos" },
          });
        }
      }

      let novoCodigo: string | undefined;
      let codigoAnterior: string | undefined;
      if (dados.tipo_imovel !== undefined && dados.tipo_imovel !== atual.tipo_imovel) {
        codigoAnterior = atual.codigo;
        novoCodigo = await gerarProximoCodigo(tx, PREFIXO_POR_TIPO_IMOVEL[dados.tipo_imovel]);
      }

      const alterado = await this.repo.atualizarComVersao(
        id,
        dados,
        {
          ...(novoCodigo ? { novoCodigo } : {}),
          ...(codigoAnterior ? { codigoAnterior } : {}),
          ...(camposValidados !== undefined ? { campos: camposValidados } : {}),
        },
        tx,
      );

      if (!alterado) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Imóvel alterado por outro usuário; recarregue antes de salvar",
        );
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "imovel",
        entidadeId: id,
        antes: atual,
        depois: alterado,
      });

      return alterado;
    });
  }

  async listarHistoricoCodigo(id: number) {
    await this.buscarPorId(id);
    return this.repo.listarHistoricoCodigo(id);
  }

  async apagarParaLixeira(id: number, ator: AtorAuditoria = {}): Promise<void> {
    const db = this.repo.exigirBanco();
    await db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx, { omitirVagasZero: false });
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Imóvel não encontrado");
      }

      const deps = await this.repo.listarDependencias(id, tx);
      if (deps.length > 0) {
        throw new DominioErro(
          "DEPENDENCIA",
          `Não é possível excluir imóvel com dependências: ${deps.join(", ")}`,
          { detalhes: { dependencias: deps } },
        );
      }

      await this.repo.moverParaLixeira(id, tx);
      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "apagar",
        entidade: "imovel",
        entidadeId: id,
        antes: atual,
        depois: null,
      });
    });
  }
}
