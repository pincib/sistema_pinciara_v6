import { Inject, Injectable } from "@nestjs/common";
import {
  type AtualizarImovelInput,
  type CotaProprietarioInput,
  type CriarImovelInput,
  CriarImovelSchema,
  cotasSomamCemPorCento,
  DominioErro,
  type FiltroImoveisInput,
  PREFIXO_POR_TIPO_IMOVEL,
} from "@pinciara/shared";
import type { Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { type AtorAuditoria, AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { CamposPersonalizadosService } from "../../nucleo/campos-personalizados/campos-personalizados.service.js";
import { ModulosRegistryService } from "../../nucleo/modulos.registry.js";
import { gerarProximoCodigo } from "../../shared-kernel/sequencias.js";
import { mapearIssuesZod } from "../../shared-kernel/zod-validacao.pipe.js";
import { PessoasService } from "../pessoas/pessoas.service.js";
import { ImoveisRepository, type ImovelDto } from "./imoveis.repository.js";

@Injectable()
export class ImoveisService {
  constructor(
    @Inject(ImoveisRepository) private readonly repo: ImoveisRepository,
    @Inject(PessoasService) private readonly pessoasService: PessoasService,
    @Inject(CamposPersonalizadosService)
    private readonly camposService: CamposPersonalizadosService,
    @Inject(ModulosRegistryService) private readonly modulos: ModulosRegistryService,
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
    const db = this.repo.exigirBanco();
    return db.transaction().execute((tx) => this.criarNaTransacao(tx, dados, ator));
  }

  async criarNaTransacao(
    tx: Transaction<BancoDados>,
    dados: CriarImovelInput,
    ator: AtorAuditoria = {},
  ): Promise<ImovelDto> {
    const cotas = dados.proprietarios.map((p) => p.cota_pb);
    // pendente sem proprietário é aceito pelo schema (ex.: importação CSV)
    const semProprietarioPermitido = dados.pendente && cotas.length === 0;
    if (!semProprietarioPermitido && !cotasSomamCemPorCento(cotas)) {
      throw new DominioErro("REGRA_NEGOCIO", "COTAS_NAO_SOMAM_100");
    }

    const camposValidados = await this.camposService.validarValores("imovel", dados.campos);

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

    const proprietariosResolvidos: CotaProprietarioInput[] = [];
    const idsVistos = new Set<number>();
    for (const item of dados.proprietarios) {
      let pessoaId: number;
      if ("nova_pessoa" in item) {
        if (!item.nova_pessoa.papeis.includes("proprietario")) {
          throw new DominioErro(
            "REGRA_NEGOCIO",
            "Proprietário criado inline deve incluir o papel 'proprietario'",
          );
        }
        const criada = await this.pessoasService.criarNaTransacao(tx, item.nova_pessoa, ator);
        pessoaId = criada.id;
      } else {
        const valido = await this.repo.verificarProprietarioValido(item.pessoa_id, tx);
        if (!valido) {
          throw new DominioErro(
            "REGRA_NEGOCIO",
            `Pessoa #${item.pessoa_id} não encontrada ou sem papel de proprietário`,
          );
        }
        pessoaId = item.pessoa_id;
      }
      if (idsVistos.has(pessoaId)) {
        throw new DominioErro("REGRA_NEGOCIO", "Proprietário repetido na lista do imóvel");
      }
      idsVistos.add(pessoaId);
      proprietariosResolvidos.push({ pessoa_id: pessoaId, cota_pb: item.cota_pb });
    }

    const prefixo = PREFIXO_POR_TIPO_IMOVEL[dados.tipo_imovel];
    const codigo = dados.codigo?.trim()
      ? dados.codigo.trim().toUpperCase()
      : await gerarProximoCodigo(tx, prefixo);

    const criado = await this.repo.inserir(
      {
        ...dados,
        codigo,
        criadoPor: ator.usuarioId ?? null,
        proprietariosResolvidos,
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
  }

  async definirProprietarios(
    id: number,
    proprietarios: readonly CotaProprietarioInput[],
    ator: AtorAuditoria = {},
  ): Promise<ImovelDto> {
    if (!cotasSomamCemPorCento(proprietarios.map((p) => p.cota_pb))) {
      throw new DominioErro("REGRA_NEGOCIO", "COTAS_NAO_SOMAM_100");
    }

    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const travou = await this.repo.travarImovelParaCotas(id, tx);
      if (!travou) {
        throw new DominioErro("NAO_ENCONTRADO", "Imóvel não encontrado");
      }

      const antes = await this.repo.buscarPorId(id, tx, { omitirVagasZero: false });
      for (const item of proprietarios) {
        const valido = await this.repo.verificarProprietarioValido(item.pessoa_id, tx);
        if (!valido) {
          throw new DominioErro(
            "REGRA_NEGOCIO",
            `Pessoa #${item.pessoa_id} não encontrada ou sem papel de proprietário`,
          );
        }
      }

      const atualizado = await this.repo.substituirProprietarios(id, proprietarios, tx);
      if (!atualizado) {
        throw new DominioErro("NAO_ENCONTRADO", "Imóvel não encontrado");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "imovel_proprietarios",
        entidadeId: id,
        antes: { proprietarios: antes?.proprietarios ?? [] },
        depois: { proprietarios: atualizado.proprietarios },
      });

      return atualizado;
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

  async listarPlacas(id: number) {
    await this.buscarPorId(id);
    if (!(await this.modulos.estaAtivo("placas"))) {
      return [];
    }
    return this.repo.listarPlacasDoImovel(id);
  }

  async concluir(
    id: number,
    opcoes: { versao?: number | undefined } = {},
    ator: AtorAuditoria = {},
  ): Promise<ImovelDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx, { omitirVagasZero: false });
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Imóvel não encontrado");
      }
      if (opcoes.versao !== undefined && atual.versao !== opcoes.versao) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Registro alterado por outro usuário; recarregue antes de concluir",
        );
      }

      const cotas = atual.proprietarios.filter((p) => p.ativo).map((p) => p.cota_pb);
      if (!cotasSomamCemPorCento(cotas)) {
        throw new DominioErro("REGRA_NEGOCIO", "COTAS_NAO_SOMAM_100");
      }

      const validacao = CriarImovelSchema.safeParse({
        ...atual,
        pendente: false,
        detalhes: {
          ...atual.detalhes,
          metragem_m2: undefined,
        },
        proprietarios: atual.proprietarios
          .filter((p) => p.ativo)
          .map((p) => ({ pessoa_id: p.pessoa_id, cota_pb: p.cota_pb })),
      });
      if (!validacao.success) {
        throw new DominioErro(
          "VALIDACAO",
          "Preencha os campos obrigatórios antes de concluir o imóvel",
          { campos: mapearIssuesZod(validacao.error.issues, "imovel") },
        );
      }

      await this.camposService.validarValores("imovel", atual.campos);

      if (!atual.pendente) {
        return atual;
      }

      const concluido = await this.repo.concluirImovel(id, atual.versao, tx);
      if (!concluido) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Registro alterado por outro usuário; recarregue antes de concluir",
        );
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "imovel",
        entidadeId: id,
        antes: { pendente: true, versao: atual.versao },
        depois: { pendente: false, versao: concluido.versao },
      });

      return concluido;
    });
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
