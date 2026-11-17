import { Inject, Injectable } from "@nestjs/common";
import {
  type AtualizarItemListaInput,
  type CriarItemListaInput,
  DominioErro,
  type NomeListaSistema,
} from "@pinciara/shared";
import { type AtorAuditoria, AuditoriaService } from "../auditoria/auditoria.service.js";
import { type ItemListaSistemaDto, ListasRepository } from "./listas.repository.js";

@Injectable()
export class ListasService {
  constructor(
    @Inject(ListasRepository) private readonly repo: ListasRepository,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  async listar(lista: NomeListaSistema, apenasAtivos = false): Promise<ItemListaSistemaDto[]> {
    return this.repo.listar(lista, apenasAtivos);
  }

  async criar(
    lista: NomeListaSistema,
    dados: CriarItemListaInput,
    ator: AtorAuditoria = {},
  ): Promise<ItemListaSistemaDto> {
    const db = this.repo.exigirBanco();
    const nome = dados.nome.trim();
    const codigo = dados.codigo?.trim() || null;

    return db.transaction().execute(async (tx) => {
      const porNome = await this.repo.buscarPorNome(lista, nome, tx);
      if (porNome) {
        throw new DominioErro("REGRA_NEGOCIO", `Já existe item '${nome}' nesta lista`);
      }

      if (codigo) {
        const porCodigo = await this.repo.buscarPorCodigo(lista, codigo, tx);
        if (porCodigo) {
          throw new DominioErro("REGRA_NEGOCIO", `Já existe item com código '${codigo}'`);
        }
      }

      const inserido = await this.repo.inserir({ lista, nome, codigo, ordem: dados.ordem }, tx);

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "lista_sistema",
        entidadeId: inserido.id,
        antes: null,
        depois: inserido,
      });

      return inserido;
    });
  }

  async atualizar(
    lista: NomeListaSistema,
    id: number,
    dados: AtualizarItemListaInput,
    ator: AtorAuditoria = {},
  ): Promise<ItemListaSistemaDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(lista, id, tx);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Item da lista não encontrado");
      }

      if (dados.nome !== undefined) {
        const conflito = await this.repo.buscarPorNome(lista, dados.nome, tx);
        if (conflito && conflito.id !== id) {
          throw new DominioErro(
            "REGRA_NEGOCIO",
            `Já existe item '${dados.nome.trim()}' nesta lista`,
          );
        }
      }

      const atualizado = await this.repo.atualizar(
        id,
        {
          ...(dados.nome !== undefined ? { nome: dados.nome.trim() } : {}),
          ...(dados.ativo !== undefined ? { ativo: dados.ativo } : {}),
          ...(dados.ordem !== undefined ? { ordem: dados.ordem } : {}),
        },
        tx,
      );

      if (!atualizado) {
        throw new DominioErro("NAO_ENCONTRADO", "Item da lista não encontrado");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "lista_sistema",
        entidadeId: id,
        antes: atual,
        depois: atualizado,
      });

      return atualizado;
    });
  }
}
