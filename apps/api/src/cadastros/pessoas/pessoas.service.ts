import { Inject, Injectable } from "@nestjs/common";
import {
  type AdicionarPapelPessoaInput,
  type AtualizarPessoaInput,
  type CriarAvaliacaoPrestadorInput,
  type CriarPessoaInput,
  CriarPessoaSchema,
  DominioErro,
  type FiltroPessoasInput,
  normalizarTelefoneBr,
  type PapelPessoa,
  PREFIXO_POR_PAPEL,
  validarCpfCnpjPorTipo,
} from "@pinciara/shared";
import type { Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { type AtorAuditoria, AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { CamposPersonalizadosService } from "../../nucleo/campos-personalizados/campos-personalizados.service.js";
import { gerarProximoCodigo } from "../../shared-kernel/sequencias.js";
import { mapearIssuesZod } from "../../shared-kernel/zod-validacao.pipe.js";
import {
  type AvaliacaoPrestadorDto,
  type PessoaDto,
  PessoasRepository,
} from "./pessoas.repository.js";

@Injectable()
export class PessoasService {
  constructor(
    @Inject(PessoasRepository) private readonly repo: PessoasRepository,
    @Inject(CamposPersonalizadosService)
    private readonly camposService: CamposPersonalizadosService,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  async listar(filtros: FiltroPessoasInput) {
    return this.repo.listar(filtros);
  }

  async buscarPorId(id: number): Promise<PessoaDto> {
    const pessoa = await this.repo.buscarPorId(id);
    if (!pessoa) {
      throw new DominioErro("NAO_ENCONTRADO", "Pessoa não encontrada");
    }
    return pessoa;
  }

  async criar(dados: CriarPessoaInput, ator: AtorAuditoria = {}): Promise<PessoaDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute((tx) => this.criarNaTransacao(tx, dados, ator));
  }

  async criarNaTransacao(
    tx: Transaction<BancoDados>,
    dados: CriarPessoaInput,
    ator: AtorAuditoria = {},
  ): Promise<PessoaDto> {
    const camposValidados = await this.camposService.validarValores("pessoa", dados.campos);

    if (dados.cpf_cnpj) {
      const existenteId = await this.repo.buscarPorCpfCnpj(dados.cpf_cnpj, tx);
      if (existenteId !== null) {
        throw new DominioErro("REGRA_NEGOCIO", "CPF ou CNPJ já cadastrado");
      }
    }

    if (dados.papeis.includes("inquilino") && dados.dados_inquilino) {
      const portalOk = await this.repo.portalExiste(dados.dados_inquilino.portal_origem_id, tx);
      if (!portalOk) {
        throw new DominioErro("VALIDACAO", "Portal de origem inválido", {
          campos: { portal_origem_id: "Portal não encontrado" },
        });
      }
      const imovelOk = await this.repo.imovelReferenciaExisteSeTabelaCriada(
        dados.dados_inquilino.imovel_referencia_id,
        tx,
      );
      if (!imovelOk) {
        throw new DominioErro("NAO_ENCONTRADO", "Imóvel de referência não encontrado");
      }
    }

    const prefixo = PREFIXO_POR_PAPEL[dados.papel_principal];
    const codigo = await gerarProximoCodigo(tx, prefixo);

    const criada = await this.repo.inserir(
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
      entidade: "pessoa",
      entidadeId: criada.id,
      antes: null,
      depois: criada,
    });

    return criada;
  }

  async atualizar(
    id: number,
    dados: AtualizarPessoaInput,
    ator: AtorAuditoria = {},
  ): Promise<PessoaDto> {
    const db = this.repo.exigirBanco();
    const atual = await this.repo.buscarPorId(id);
    if (!atual) {
      throw new DominioErro("NAO_ENCONTRADO", "Pessoa não encontrada");
    }

    let cpfNormalizado: string | null | undefined;
    if (dados.cpf_cnpj !== undefined) {
      cpfNormalizado =
        dados.cpf_cnpj && dados.cpf_cnpj.trim() !== ""
          ? validarCpfCnpjPorTipo(atual.tipo_pessoa, dados.cpf_cnpj)
          : null;
    }

    let telefoneNormalizado: string | null | undefined;
    if (dados.telefone !== undefined) {
      telefoneNormalizado =
        dados.telefone && dados.telefone.trim() !== ""
          ? normalizarTelefoneBr(dados.telefone)
          : null;
    }

    const emailNormalizado =
      dados.email !== undefined
        ? dados.email
          ? dados.email.trim().toLowerCase()
          : null
        : undefined;

    const camposValidados =
      dados.campos !== undefined
        ? await this.camposService.validarValores("pessoa", dados.campos, atual.campos)
        : undefined;

    return db.transaction().execute(async (tx) => {
      if (
        cpfNormalizado !== undefined &&
        cpfNormalizado !== null &&
        cpfNormalizado !== atual.cpf_cnpj
      ) {
        const conflito = await this.repo.buscarPorCpfCnpj(cpfNormalizado, tx);
        if (conflito !== null && conflito !== id) {
          throw new DominioErro("REGRA_NEGOCIO", "CPF ou CNPJ já cadastrado em outra pessoa");
        }
      }

      if (dados.dados_inquilino && atual.papeis.includes("inquilino")) {
        const portalOk = await this.repo.portalExiste(dados.dados_inquilino.portal_origem_id, tx);
        if (!portalOk) {
          throw new DominioErro("VALIDACAO", "Portal de origem inválido", {
            campos: { portal_origem_id: "Portal não encontrado" },
          });
        }
        const imovelOk = await this.repo.imovelReferenciaExisteSeTabelaCriada(
          dados.dados_inquilino.imovel_referencia_id,
          tx,
        );
        if (!imovelOk) {
          throw new DominioErro("NAO_ENCONTRADO", "Imóvel de referência não encontrado");
        }
      }

      const atualizada = await this.repo.atualizarComVersao(
        id,
        dados,
        {
          ...(cpfNormalizado !== undefined ? { cpf_cnpj: cpfNormalizado } : {}),
          ...(telefoneNormalizado !== undefined ? { telefone: telefoneNormalizado } : {}),
          ...(emailNormalizado !== undefined ? { email: emailNormalizado } : {}),
          ...(dados.emails_extras !== undefined
            ? { emails_extras: dados.emails_extras.map((e) => e.trim().toLowerCase()) }
            : {}),
          ...(camposValidados !== undefined ? { campos: camposValidados } : {}),
        },
        atual.papeis,
        tx,
      );

      if (!atualizada) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Registro alterado por outro usuário; recarregue antes de salvar",
        );
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "pessoa",
        entidadeId: id,
        antes: atual,
        depois: atualizada,
      });

      return atualizada;
    });
  }

  async adicionarPapel(
    id: number,
    dados: AdicionarPapelPessoaInput,
    ator: AtorAuditoria = {},
  ): Promise<PessoaDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Pessoa não encontrada");
      }

      if (dados.papel === "inquilino" && dados.dados_inquilino) {
        const portalOk = await this.repo.portalExiste(dados.dados_inquilino.portal_origem_id, tx);
        if (!portalOk) {
          throw new DominioErro("VALIDACAO", "Portal de origem inválido", {
            campos: { portal_origem_id: "Portal não encontrado" },
          });
        }
        const imovelOk = await this.repo.imovelReferenciaExisteSeTabelaCriada(
          dados.dados_inquilino.imovel_referencia_id,
          tx,
        );
        if (!imovelOk) {
          throw new DominioErro("NAO_ENCONTRADO", "Imóvel de referência não encontrado");
        }
      }

      await this.repo.gravarDadosPapel(id, dados.papel, dados, tx);
      const atualizada = await this.repo.buscarPorId(id, tx);
      if (!atualizada) {
        throw new DominioErro("NAO_ENCONTRADO", "Pessoa não encontrada");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "pessoa",
        entidadeId: id,
        antes: { papeis: atual.papeis },
        depois: { papeis: atualizada.papeis, papel_adicionado: dados.papel },
      });

      return atualizada;
    });
  }

  async removerPapel(id: number, papel: PapelPessoa, ator: AtorAuditoria = {}): Promise<PessoaDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Pessoa não encontrada");
      }
      if (!atual.papeis.includes(papel)) {
        throw new DominioErro("NAO_ENCONTRADO", "Pessoa não possui este papel");
      }
      if (atual.papeis.length <= 1) {
        throw new DominioErro("REGRA_NEGOCIO", "Pessoa deve manter ao menos um papel");
      }
      if (papel === atual.papel_principal) {
        throw new DominioErro("REGRA_NEGOCIO", "Não é possível remover o papel principal");
      }

      const deps = await this.repo.listarDependencias(id, tx, papel);
      if (deps.length > 0) {
        throw new DominioErro(
          "DEPENDENCIA",
          `Não é possível remover papel '${papel}': ${deps.join(", ")}`,
          { detalhes: { dependencias: deps } },
        );
      }

      await this.repo.removerPapel(id, papel, tx);
      const atualizada = await this.repo.buscarPorId(id, tx);
      if (!atualizada) {
        throw new DominioErro("NAO_ENCONTRADO", "Pessoa não encontrada");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "pessoa",
        entidadeId: id,
        antes: { papeis: atual.papeis },
        depois: { papeis: atualizada.papeis, papel_removido: papel },
      });

      return atualizada;
    });
  }

  async avaliarPrestador(
    id: number,
    dados: CriarAvaliacaoPrestadorInput,
    ator: AtorAuditoria = {},
  ): Promise<AvaliacaoPrestadorDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Pessoa não encontrada");
      }
      if (!atual.papeis.includes("prestador")) {
        throw new DominioErro("REGRA_NEGOCIO", "Avaliações são permitidas apenas para prestadores");
      }

      const avaliacao = await this.repo.inserirAvaliacao(
        id,
        dados.nota,
        dados.comentario ?? null,
        ator.usuarioId ?? null,
        tx,
      );

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "pessoa",
        entidadeId: id,
        antes: null,
        depois: { avaliacao_id: avaliacao.id, nota: avaliacao.nota },
      });

      return avaliacao;
    });
  }

  async listarLinhaDoTempo(id: number) {
    await this.buscarPorId(id);
    return this.repo.listarLinhaDoTempo(id);
  }

  async concluir(
    id: number,
    opcoes: { versao?: number | undefined } = {},
    ator: AtorAuditoria = {},
  ): Promise<PessoaDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Pessoa não encontrada");
      }
      if (opcoes.versao !== undefined && atual.versao !== opcoes.versao) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Registro alterado por outro usuário; recarregue antes de concluir",
        );
      }

      const validacao = CriarPessoaSchema.safeParse({
        ...atual,
        pendente: false,
      });
      if (!validacao.success) {
        throw new DominioErro(
          "VALIDACAO",
          "Preencha os campos obrigatórios antes de concluir o cadastro",
          { campos: mapearIssuesZod(validacao.error.issues, "pessoa") },
        );
      }

      await this.camposService.validarValores("pessoa", atual.campos);

      if (!atual.pendente) {
        return atual;
      }

      const concluida = await this.repo.concluirPessoa(id, atual.versao, tx);
      if (!concluida) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Registro alterado por outro usuário; recarregue antes de concluir",
        );
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "pessoa",
        entidadeId: id,
        antes: { pendente: true, versao: atual.versao },
        depois: { pendente: false, versao: concluida.versao },
      });

      return concluida;
    });
  }

  async apagarParaLixeira(id: number, ator: AtorAuditoria = {}): Promise<void> {
    const db = this.repo.exigirBanco();
    await db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Pessoa não encontrada");
      }

      const deps = await this.repo.listarDependencias(id, tx);
      if (deps.length > 0) {
        throw new DominioErro(
          "DEPENDENCIA",
          `Não é possível excluir pessoa com dependências: ${deps.join(", ")}`,
          { detalhes: { dependencias: deps } },
        );
      }

      await this.repo.moverParaLixeira(id, tx);
      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "apagar",
        entidade: "pessoa",
        entidadeId: id,
        antes: atual,
        depois: null,
      });
    });
  }
}
