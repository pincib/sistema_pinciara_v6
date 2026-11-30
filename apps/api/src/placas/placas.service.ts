import { Inject, Injectable } from "@nestjs/common";
import {
  type AtualizarPlacaInput,
  type ChaveMinimoPlacaInput,
  type CriarPlacaInput,
  DominioErro,
  type FiltroPlacasInput,
  type ItemMinimoPlacaInput,
  type MoverPlacaInput,
} from "@pinciara/shared";
import { sql } from "kysely";
import { type AtorAuditoria, AuditoriaService } from "../nucleo/auditoria/auditoria.service.js";
import { gerarProximoCodigo } from "../shared-kernel/sequencias.js";
import { type PlacaDto, PlacasRepository } from "./placas.repository.js";

function validarCoerenciaDatasPlaca(dados: {
  data_instalacao?: string | null | undefined;
  data_expiracao?: string | null | undefined;
  data_remocao?: string | null | undefined;
}): void {
  if (
    dados.data_instalacao &&
    dados.data_expiracao &&
    dados.data_expiracao < dados.data_instalacao
  ) {
    throw new DominioErro("VALIDACAO", "Data de expiração não pode ser anterior à instalação", {
      campos: { data_expiracao: "Deve ser >= data de instalação" },
    });
  }
  if (dados.data_instalacao && dados.data_remocao && dados.data_remocao < dados.data_instalacao) {
    throw new DominioErro("VALIDACAO", "Data de remoção não pode ser anterior à instalação", {
      campos: { data_remocao: "Deve ser >= data de instalação" },
    });
  }
}

@Injectable()
export class PlacasService {
  constructor(
    @Inject(PlacasRepository) private readonly repo: PlacasRepository,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  async listar(filtros: FiltroPlacasInput) {
    return this.repo.listar(filtros);
  }

  async buscarPorId(id: number): Promise<PlacaDto> {
    const placa = await this.repo.buscarPorId(id);
    if (!placa) {
      throw new DominioErro("NAO_ENCONTRADO", "Placa não encontrada");
    }
    return placa;
  }

  async criar(dados: CriarPlacaInput, ator: AtorAuditoria = {}): Promise<PlacaDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      if (dados.estado_inicial === "utilizada") {
        if (!dados.imovel_id) {
          throw new DominioErro("VALIDACAO", "Imóvel é obrigatório para placa utilizada", {
            campos: { imovel_id: "Informe o imóvel" },
          });
        }
        const imovelOk = await this.repo.imovelExiste(dados.imovel_id, tx);
        if (!imovelOk) {
          throw new DominioErro("NAO_ENCONTRADO", "Imóvel não encontrado");
        }
      }

      const codigo = await gerarProximoCodigo(tx, "PC");
      const criada = await this.repo.inserir(
        {
          ...dados,
          codigo,
          criadoPor: ator.usuarioId ?? null,
        },
        tx,
      );

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "placa",
        entidadeId: criada.id,
        antes: null,
        depois: criada,
      });

      return criada;
    });
  }

  async atualizar(
    id: number,
    dados: AtualizarPlacaInput,
    ator: AtorAuditoria = {},
  ): Promise<PlacaDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Placa não encontrada");
      }

      validarCoerenciaDatasPlaca({
        data_instalacao:
          dados.data_instalacao !== undefined ? dados.data_instalacao : atual.data_instalacao,
        data_expiracao:
          dados.data_expiracao !== undefined ? dados.data_expiracao : atual.data_expiracao,
        data_remocao: dados.data_remocao !== undefined ? dados.data_remocao : atual.data_remocao,
      });

      const alterada = await this.repo.atualizarComVersao(id, dados, tx);
      if (!alterada) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Placa alterada por outro usuário; recarregue antes de salvar",
        );
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "placa",
        entidadeId: id,
        antes: atual,
        depois: alterada,
      });

      return alterada;
    });
  }

  async mover(id: number, dados: MoverPlacaInput, ator: AtorAuditoria = {}): Promise<PlacaDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Placa não encontrada");
      }

      if (dados.paraEstado === "utilizada") {
        if (!dados.imovelId) {
          throw new DominioErro("VALIDACAO", "Imóvel é obrigatório para placa utilizada", {
            campos: { imovelId: "Informe o imóvel" },
          });
        }
        const imovelOk = await this.repo.imovelExiste(dados.imovelId, tx);
        if (!imovelOk) {
          throw new DominioErro("NAO_ENCONTRADO", "Imóvel não encontrado");
        }
      }

      validarCoerenciaDatasPlaca({
        data_instalacao:
          dados.data_instalacao !== undefined ? dados.data_instalacao : atual.data_instalacao,
        data_expiracao:
          dados.data_expiracao !== undefined ? dados.data_expiracao : atual.data_expiracao,
        data_remocao: dados.data_remocao !== undefined ? dados.data_remocao : atual.data_remocao,
      });

      const movida = await this.repo.moverComVersao(atual, dados, ator.usuarioId ?? null, tx);
      if (!movida) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Placa alterada por outro usuário; recarregue antes de mover",
        );
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "placa",
        entidadeId: id,
        antes: atual,
        depois: movida,
      });

      return movida;
    });
  }

  async listarMovimentos(id: number) {
    await this.buscarPorId(id);
    return this.repo.listarMovimentos(id);
  }

  async listarMinimos() {
    return this.repo.listarMinimos();
  }

  async obterQuadro() {
    const [minimos, placas] = await Promise.all([
      this.repo.listarMinimos(),
      this.repo.listarAtivasQuadro(),
    ]);

    const estoque = placas.filter((p) => p.estado === "estoque");
    const aFazer = placas.filter((p) => p.estado === "a_fazer");
    const utilizadas = placas.filter((p) => p.estado === "utilizada");
    const manutencao = placas.filter((p) => p.estado === "manutencao");

    const minimo = minimos.map((m) => {
      const corresponde = (p: PlacaDto) =>
        p.material === m.material &&
        p.altura_cm === m.altura_cm &&
        p.comprimento_cm === m.comprimento_cm &&
        p.pretensao === m.pretensao;
      const quantidadeEstoque = estoque.filter(corresponde).length;
      const quantidadeAFazer = aFazer.filter(corresponde).length;
      const quantidadeDisponivel = quantidadeEstoque + quantidadeAFazer;
      const falta = Math.max(m.quantidade_minima - quantidadeDisponivel, 0);
      return {
        ...m,
        quantidade_estoque: quantidadeEstoque,
        quantidade_a_fazer: quantidadeAFazer,
        quantidade_disponivel: quantidadeDisponivel,
        falta,
      };
    });

    const faltas = minimo.filter((m) => m.falta > 0);
    const totalFaltas = faltas.reduce((acc, item) => acc + item.falta, 0);

    return {
      colunas: {
        minimo,
        estoque,
        a_fazer: aFazer,
        utilizadas,
        manutencao,
      },
      faltas,
      contadores: {
        minimo: minimo.length,
        faltas: totalFaltas,
        estoque: estoque.length,
        a_fazer: aFazer.length,
        utilizadas: utilizadas.length,
        manutencao: manutencao.length,
      },
    };
  }

  async salvarMinimos(itens: readonly ItemMinimoPlacaInput[], ator: AtorAuditoria = {}) {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const antes = await this.repo.listarMinimos(tx);
      const depois = await this.repo.salvarMinimos(itens, tx);
      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "placa_minimos",
        entidadeId: null,
        antes,
        depois,
      });
      return depois;
    });
  }

  async apagarMinimo(chave: ChaveMinimoPlacaInput, ator: AtorAuditoria = {}): Promise<void> {
    const db = this.repo.exigirBanco();
    await db.transaction().execute(async (tx) => {
      const antes = (await this.repo.listarMinimos(tx)).find(
        (m) =>
          m.material === chave.material &&
          m.altura_cm === chave.altura_cm &&
          m.comprimento_cm === chave.comprimento_cm &&
          m.pretensao === chave.pretensao,
      );
      if (!antes || !(await this.repo.apagarMinimo(chave, tx))) {
        throw new DominioErro("NAO_ENCONTRADO", "Mínimo não encontrado");
      }
      // sem lixeira própria: o "antes" na auditoria permite recriar a regra
      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "apagar",
        entidade: "placa_minimos",
        entidadeId: null,
        antes,
        depois: null,
      });
    });
  }

  async criarFaltantes(ator: AtorAuditoria = {}): Promise<PlacaDto[]> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      await sql`SELECT pg_advisory_xact_lock(hashtext('public.placa_minimos'))`.execute(tx);
      const minimos = await this.repo.listarMinimos(tx);
      const criadas: PlacaDto[] = [];

      for (const regra of minimos) {
        const atual = await this.repo.contarDisponiveisParaMinimo(
          regra.material,
          regra.altura_cm,
          regra.comprimento_cm,
          regra.pretensao,
          tx,
        );
        const falta = regra.quantidade_minima - atual;
        for (let i = 0; i < falta; i += 1) {
          const codigo = await gerarProximoCodigo(tx, "PC");
          const placa = await this.repo.inserir(
            {
              altura_cm: regra.altura_cm,
              comprimento_cm: regra.comprimento_cm,
              material: regra.material,
              pretensao: regra.pretensao,
              estado_inicial: "a_fazer",
              observacoes: "Gerada automaticamente pelo estoque mínimo",
              codigo,
              criadoPor: ator.usuarioId ?? null,
            },
            tx,
          );
          criadas.push(placa);
        }
      }

      if (criadas.length > 0) {
        await this.auditoria.registrar(tx, {
          usuarioId: ator.usuarioId ?? null,
          ip: ator.ip ?? null,
          acao: "criar",
          entidade: "placa_faltantes",
          entidadeId: null,
          antes: null,
          depois: { quantidade: criadas.length, codigos: criadas.map((c) => c.codigo) },
        });
      }

      return criadas;
    });
  }

  async apagarParaLixeira(id: number, ator: AtorAuditoria = {}): Promise<void> {
    const db = this.repo.exigirBanco();
    await db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Placa não encontrada");
      }
      if (atual.estado === "utilizada") {
        await this.repo.desvincularParaLixeira(atual, ator.usuarioId ?? null, tx);
      }

      await this.repo.moverParaLixeira(id, tx);
      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "apagar",
        entidade: "placa",
        entidadeId: id,
        antes: atual,
        depois: null,
      });
    });
  }
}
