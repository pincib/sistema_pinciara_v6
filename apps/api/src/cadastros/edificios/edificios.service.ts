import { Inject, Injectable } from "@nestjs/common";
import {
  type AtualizarEdificioInput,
  type CriarEdificioInput,
  DominioErro,
  type FiltroEdificiosInput,
} from "@pinciara/shared";
import { type AtorAuditoria, AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { gerarProximoCodigo } from "../../shared-kernel/sequencias.js";
import { type EdificioDto, EdificiosRepository } from "./edificios.repository.js";

@Injectable()
export class EdificiosService {
  constructor(
    @Inject(EdificiosRepository) private readonly repo: EdificiosRepository,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  async listar(filtros: FiltroEdificiosInput) {
    return this.repo.listar(filtros);
  }

  async buscarPorId(id: number): Promise<EdificioDto> {
    const ed = await this.repo.buscarPorId(id);
    if (!ed) {
      throw new DominioErro("NAO_ENCONTRADO", "Edifício não encontrado");
    }
    return ed;
  }

  async criar(dados: CriarEdificioInput, ator: AtorAuditoria = {}): Promise<EdificioDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const codigo = await gerarProximoCodigo(tx, "ED");
      const criado = await this.repo.inserir(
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
        entidade: "edificio",
        entidadeId: criado.id,
        antes: null,
        depois: criado,
      });

      return criado;
    });
  }

  async atualizar(
    id: number,
    dados: AtualizarEdificioInput,
    ator: AtorAuditoria = {},
  ): Promise<EdificioDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Edifício não encontrado");
      }

      const alterado = await this.repo.atualizarComVersao(id, dados, tx);
      if (!alterado) {
        throw new DominioErro(
          "CONFLITO_VERSAO",
          "Edifício alterado por outro usuário; recarregue antes de salvar",
        );
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "edificio",
        entidadeId: id,
        antes: atual,
        depois: alterado,
      });

      return alterado;
    });
  }

  async apagarParaLixeira(id: number, ator: AtorAuditoria = {}): Promise<void> {
    const db = this.repo.exigirBanco();
    await db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Edifício não encontrado");
      }
      const qtdImoveis = await this.repo.contarImoveisVinculados(id, tx);
      if (qtdImoveis > 0) {
        throw new DominioErro(
          "DEPENDENCIA",
          `Não é possível excluir edifício com ${qtdImoveis} imóvel(is) vinculado(s)`,
          { detalhes: { dependencias: [`${qtdImoveis} imóvel(is) vinculado(s)`] } },
        );
      }

      await this.repo.moverParaLixeira(id, tx);
      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "apagar",
        entidade: "edificio",
        entidadeId: id,
        antes: atual,
        depois: null,
      });
    });
  }
}
