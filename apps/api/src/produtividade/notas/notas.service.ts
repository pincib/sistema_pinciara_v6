import { Inject, Injectable } from "@nestjs/common";
import {
  type AtualizarNotaInput,
  type CriarNotaInput,
  DominioErro,
  type FavoritarNotaInput,
  type FiltroNotasInput,
  type MoverNotaInput,
  type PerfilUsuario,
} from "@pinciara/shared";
import { sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { PermissoesService } from "../../nucleo/perfis/permissoes.service.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import { type NotaDto, NotasRepository, type NotaVersaoDto } from "./notas.repository.js";

const PASSO_POSICAO_NOTA = 1_000_000_000n;

@Injectable()
export class NotasService {
  constructor(
    @Inject(NotasRepository) private readonly repo: NotasRepository,
    @Inject(PermissoesService) private readonly permissoes: PermissoesService,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
  ) {}

  private async verificarAutorizacaoEdicao(
    criadoPor: number | null,
    usuario: { id: number; perfil: PerfilUsuario },
  ): Promise<void> {
    if (criadoPor === usuario.id) {
      return;
    }
    const podeGerenciar = await this.permissoes.temPermissao(
      usuario.perfil,
      "produtividade",
      "gerenciar",
    );
    if (!podeGerenciar) {
      throw new DominioErro("SEM_PERMISSAO", "Somente o autor ou gerência pode alterar esta nota");
    }
  }

  private async gravarSnapshot(
    tx: Transaction<BancoDados>,
    nota: { id: number; versao: number; titulo: string; conteudo: Record<string, unknown> },
    usuarioId: number | null,
  ): Promise<void> {
    await tx
      .insertInto("nota_versoes")
      .values({
        nota_id: nota.id,
        versao: nota.versao,
        titulo: nota.titulo,
        conteudo: nota.conteudo,
        criado_por: usuarioId,
      })
      .execute();
  }

  async listar(filtro: FiltroNotasInput) {
    return this.repo.listar(filtro);
  }

  async buscarPorId(id: number): Promise<NotaDto> {
    const nota = await this.repo.buscarPorId(id);
    if (!nota) {
      throw new DominioErro("NAO_ENCONTRADO", "Nota não encontrada");
    }
    return nota;
  }

  async criar(
    dados: CriarNotaInput,
    usuario: { id: number; ip?: string | null },
  ): Promise<NotaDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      if (dados.parent_id) {
        const pai = await tx
          .selectFrom("notas")
          .select("id")
          .where("id", "=", dados.parent_id)
          .where("deletado_em", "is", null)
          .executeTakeFirst();
        if (!pai) {
          throw new DominioErro("NAO_ENCONTRADO", "Nota pai não encontrada");
        }
      }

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

      if (dados.lead_id) {
        const lead = await tx
          .selectFrom("leads")
          .select("id")
          .where("id", "=", dados.lead_id)
          .where("deletado_em", "is", null)
          .executeTakeFirst();
        if (!lead) {
          throw new DominioErro("NAO_ENCONTRADO", "Lead não encontrado");
        }
      }

      if (dados.pessoa_id) {
        const pessoa = await tx
          .selectFrom("pessoas")
          .select("id")
          .where("id", "=", dados.pessoa_id)
          .where("deletado_em", "is", null)
          .executeTakeFirst();
        if (!pessoa) {
          throw new DominioErro("NAO_ENCONTRADO", "Pessoa não encontrada");
        }
      }

      const maxRow = await tx
        .selectFrom("notas")
        .select(sql<string | null>`max(posicao)::text`.as("max_pos"))
        .where((eb) =>
          dados.parent_id ? eb("parent_id", "=", dados.parent_id) : eb("parent_id", "is", null),
        )
        .executeTakeFirst();
      const novaPos = (maxRow?.max_pos ? BigInt(maxRow.max_pos) : 0n) + PASSO_POSICAO_NOTA;

      const inserida = await tx
        .insertInto("notas")
        .values({
          parent_id: dados.parent_id ?? null,
          titulo: dados.titulo,
          conteudo: dados.conteudo as unknown as Record<string, unknown>,
          favorita: dados.favorita,
          estado: "ativa",
          arquivado_em: null,
          imovel_id: dados.imovel_id ?? null,
          lead_id: dados.lead_id ?? null,
          pessoa_id: dados.pessoa_id ?? null,
          posicao: novaPos,
          criado_por: usuario.id,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      await this.gravarSnapshot(tx, inserida, usuario.id);

      const dto = await this.repo.buscarPorId(inserida.id, tx);
      if (!dto) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao carregar nota criada");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: usuario.id,
        ip: usuario.ip ?? null,
        acao: "criar",
        entidade: "nota",
        entidadeId: String(dto.id),
        depois: { titulo: dto.titulo, parent_id: dto.parent_id },
      });

      return dto;
    });
  }

  async atualizar(
    id: number,
    dados: AtualizarNotaInput,
    usuario: { id: number; perfil: PerfilUsuario; ip?: string | null },
  ): Promise<NotaDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const atual = await tx
        .selectFrom("notas")
        .selectAll()
        .where("id", "=", id)
        .where("deletado_em", "is", null)
        .forUpdate()
        .executeTakeFirst();
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Nota não encontrada");
      }
      await this.verificarAutorizacaoEdicao(atual.criado_por, usuario);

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
      if (dados.lead_id) {
        const lead = await tx
          .selectFrom("leads")
          .select("id")
          .where("id", "=", dados.lead_id)
          .where("deletado_em", "is", null)
          .executeTakeFirst();
        if (!lead) {
          throw new DominioErro("NAO_ENCONTRADO", "Lead não encontrado");
        }
      }
      if (dados.pessoa_id) {
        const pessoa = await tx
          .selectFrom("pessoas")
          .select("id")
          .where("id", "=", dados.pessoa_id)
          .where("deletado_em", "is", null)
          .executeTakeFirst();
        if (!pessoa) {
          throw new DominioErro("NAO_ENCONTRADO", "Pessoa não encontrada");
        }
      }

      const atualizada = await tx
        .updateTable("notas")
        .set({
          ...(dados.titulo !== undefined ? { titulo: dados.titulo } : {}),
          ...(dados.conteudo !== undefined
            ? { conteudo: dados.conteudo as unknown as Record<string, unknown> }
            : {}),
          ...(dados.imovel_id !== undefined ? { imovel_id: dados.imovel_id } : {}),
          ...(dados.lead_id !== undefined ? { lead_id: dados.lead_id } : {}),
          ...(dados.pessoa_id !== undefined ? { pessoa_id: dados.pessoa_id } : {}),
          atualizado_em: agora,
        })
        .where("id", "=", id)
        .where("versao", "=", dados.versao)
        .returningAll()
        .executeTakeFirst();

      if (!atualizada) {
        throw new DominioErro("CONFLITO_VERSAO", "Nota alterada por outro usuário");
      }

      await this.gravarSnapshot(tx, atualizada, usuario.id);

      const dto = await this.repo.buscarPorId(id, tx);
      if (!dto) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao recarregar nota");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: usuario.id,
        ip: usuario.ip ?? null,
        acao: "alterar",
        entidade: "nota",
        entidadeId: String(id),
        antes: { versao: atual.versao },
        depois: { versao: dto.versao },
      });

      return dto;
    });
  }

  async mover(
    id: number,
    dados: MoverNotaInput,
    usuario: { id: number; perfil: PerfilUsuario; ip?: string | null },
  ): Promise<NotaDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const atual = await tx
        .selectFrom("notas")
        .select(["id", "parent_id", "criado_por"])
        .where("id", "=", id)
        .where("deletado_em", "is", null)
        .forUpdate()
        .executeTakeFirst();
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Nota não encontrada");
      }
      await this.verificarAutorizacaoEdicao(atual.criado_por, usuario);

      if (dados.parentId !== null) {
        if (dados.parentId === id) {
          throw new DominioErro("REGRA_NEGOCIO", "Uma nota não pode ser pai de si mesma");
        }
        const descendentes = await sql<{ id: number }>`
          WITH RECURSIVE arvore AS (
            SELECT id FROM public.notas WHERE id = ${id}
            UNION ALL
            SELECT n.id FROM public.notas n INNER JOIN arvore a ON n.parent_id = a.id
          )
          SELECT id FROM arvore WHERE id = ${dados.parentId}
        `.execute(tx);
        if (descendentes.rows.length > 0) {
          throw new DominioErro("REGRA_NEGOCIO", "Movimento criaria ciclo na árvore de notas");
        }
        const novoPai = await tx
          .selectFrom("notas")
          .select("id")
          .where("id", "=", dados.parentId)
          .where("deletado_em", "is", null)
          .executeTakeFirst();
        if (!novoPai) {
          throw new DominioErro("NAO_ENCONTRADO", "Nota pai de destino não encontrada");
        }
      }

      const novaPosicao = dados.posicao ? BigInt(dados.posicao) : undefined;
      await tx
        .updateTable("notas")
        .set({
          parent_id: dados.parentId,
          ...(novaPosicao !== undefined ? { posicao: novaPosicao } : {}),
          atualizado_em: agora,
        })
        .where("id", "=", id)
        .execute();

      const dto = await this.repo.buscarPorId(id, tx);
      if (!dto) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao recarregar nota movida");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: usuario.id,
        ip: usuario.ip ?? null,
        acao: "alterar",
        entidade: "nota",
        entidadeId: String(id),
        antes: { parent_id: atual.parent_id },
        depois: { parent_id: dto.parent_id },
      });

      return dto;
    });
  }

  async favoritar(
    id: number,
    dados: FavoritarNotaInput,
    usuario: { id: number; perfil: PerfilUsuario; ip?: string | null },
  ): Promise<NotaDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();
    return db.transaction().execute(async (tx) => {
      const atual = await tx
        .selectFrom("notas")
        .select(["id", "favorita", "criado_por"])
        .where("id", "=", id)
        .where("deletado_em", "is", null)
        .forUpdate()
        .executeTakeFirst();
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Nota não encontrada");
      }
      await this.verificarAutorizacaoEdicao(atual.criado_por, usuario);
      const novoValor = dados.favorita ?? !atual.favorita;
      await tx
        .updateTable("notas")
        .set({ favorita: novoValor, atualizado_em: agora })
        .where("id", "=", id)
        .execute();
      await this.auditoria.registrar(tx, {
        usuarioId: usuario.id,
        ip: usuario.ip ?? null,
        acao: "alterar",
        entidade: "nota",
        entidadeId: id,
        antes: { favorita: atual.favorita },
        depois: { favorita: novoValor },
      });
      const dto = await this.repo.buscarPorId(id, tx);
      if (!dto) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao recarregar nota");
      }
      return dto;
    });
  }

  async definirArquivamento(
    id: number,
    arquivar: boolean,
    usuario: { id: number; perfil: PerfilUsuario; ip?: string | null },
  ): Promise<NotaDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const atual = await tx
        .selectFrom("notas")
        .select(["id", "estado", "criado_por"])
        .where("id", "=", id)
        .where("deletado_em", "is", null)
        .forUpdate()
        .executeTakeFirst();
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Nota não encontrada");
      }
      await this.verificarAutorizacaoEdicao(atual.criado_por, usuario);

      await tx
        .updateTable("notas")
        .set({
          estado: arquivar ? "arquivada" : "ativa",
          arquivado_em: arquivar ? agora : null,
          atualizado_em: agora,
        })
        .where("id", "=", id)
        .execute();

      const dto = await this.repo.buscarPorId(id, tx);
      if (!dto) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao recarregar nota");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: usuario.id,
        ip: usuario.ip ?? null,
        acao: "alterar",
        entidade: "nota",
        entidadeId: String(id),
        antes: { estado: atual.estado },
        depois: { estado: dto.estado },
      });

      return dto;
    });
  }

  async enviarParaLixeira(
    id: number,
    usuario: { id: number; perfil: PerfilUsuario; ip?: string | null },
  ): Promise<void> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();

    await db.transaction().execute(async (tx) => {
      const atual = await tx
        .selectFrom("notas")
        .select(["id", "criado_por", "titulo"])
        .where("id", "=", id)
        .where("deletado_em", "is", null)
        .forUpdate()
        .executeTakeFirst();
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Nota não encontrada");
      }
      await this.verificarAutorizacaoEdicao(atual.criado_por, usuario);

      await sql`
        WITH RECURSIVE arvore AS (
          SELECT id FROM public.notas WHERE id = ${id}
          UNION ALL
          SELECT n.id FROM public.notas n
          INNER JOIN arvore a ON n.parent_id = a.id
          WHERE n.deletado_em IS NULL
        )
        UPDATE public.notas AS tgt
        SET estado = 'lixeira',
            deletado_em = ${agora},
            atualizado_em = ${agora}
        FROM arvore
        WHERE tgt.id = arvore.id
      `.execute(tx);

      await this.auditoria.registrar(tx, {
        usuarioId: usuario.id,
        ip: usuario.ip ?? null,
        acao: "apagar",
        entidade: "nota",
        entidadeId: String(id),
        antes: { titulo: atual.titulo },
      });
    });
  }

  async restaurarDaLixeiraNaTransacao(
    tx: Transaction<BancoDados>,
    id: number,
  ): Promise<NotaDto | null> {
    const atual = await tx
      .selectFrom("notas")
      .select(["id", "deletado_em"])
      .where("id", "=", id)
      .where("deletado_em", "is not", null)
      .executeTakeFirst();
    if (!atual) {
      return null;
    }

    const agora = this.relogio.agora();
    await sql`
      WITH RECURSIVE arvore AS (
        SELECT id FROM public.notas WHERE id = ${id}
        UNION ALL
        SELECT n.id FROM public.notas n
        INNER JOIN arvore a ON n.parent_id = a.id
        WHERE n.deletado_em IS NOT NULL
      )
      UPDATE public.notas AS tgt
      SET deletado_em = NULL,
          estado = CASE WHEN tgt.arquivado_em IS NOT NULL THEN 'arquivada' ELSE 'ativa' END,
          atualizado_em = ${agora}
      FROM arvore
      WHERE tgt.id = arvore.id
    `.execute(tx);

    return this.repo.buscarPorId(id, tx);
  }

  async listarVersoes(notaId: number): Promise<{ dados: NotaVersaoDto[] }> {
    const nota = await this.repo.buscarPorId(notaId, undefined, true);
    if (!nota) {
      throw new DominioErro("NAO_ENCONTRADO", "Nota não encontrada");
    }
    const dados = await this.repo.listarVersoes(notaId);
    return { dados };
  }

  async restaurarVersao(
    notaId: number,
    versaoAlvo: number,
    usuario: { id: number; perfil: PerfilUsuario; ip?: string | null },
  ): Promise<NotaDto> {
    const db = this.repo.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      const atual = await tx
        .selectFrom("notas")
        .selectAll()
        .where("id", "=", notaId)
        .where("deletado_em", "is", null)
        .forUpdate()
        .executeTakeFirst();
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Nota não encontrada");
      }
      await this.verificarAutorizacaoEdicao(atual.criado_por, usuario);

      const snapshot = await tx
        .selectFrom("nota_versoes")
        .selectAll()
        .where("nota_id", "=", notaId)
        .where("versao", "=", versaoAlvo)
        .executeTakeFirst();
      if (!snapshot) {
        throw new DominioErro("NAO_ENCONTRADO", `Versão ${versaoAlvo} da nota não encontrada`);
      }

      const atualizada = await tx
        .updateTable("notas")
        .set({
          titulo: snapshot.titulo,
          conteudo: snapshot.conteudo,
          atualizado_em: agora,
        })
        .where("id", "=", notaId)
        .returningAll()
        .executeTakeFirstOrThrow();

      await this.gravarSnapshot(tx, atualizada, usuario.id);

      const dto = await this.repo.buscarPorId(notaId, tx);
      if (!dto) {
        throw new DominioErro("ERRO_INTERNO", "Falha ao recarregar nota restaurada");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: usuario.id,
        ip: usuario.ip ?? null,
        acao: "alterar",
        entidade: "nota",
        entidadeId: String(notaId),
        antes: { versao: atual.versao },
        depois: { versao: dto.versao, restaurada_da_versao: versaoAlvo },
      });

      return dto;
    });
  }
}
