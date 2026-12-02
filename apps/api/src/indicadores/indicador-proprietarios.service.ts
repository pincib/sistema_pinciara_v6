import { Inject, Injectable } from "@nestjs/common";
import { DominioErro } from "@pinciara/shared";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";

@Injectable()
export class IndicadorProprietariosService {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  async calcular() {
    if (!this.db) {
      throw new DominioErro("ERRO_INTERNO", "Banco de dados indisponível");
    }
    const db = this.db;

    // qtd de imóveis ativos (não excluídos) por proprietário vivo
    const base = sql`
      SELECT p.id, p.codigo, p.nome, p.pendente, p.telefone, p.email,
        pr.pix_chave, pr.conta,
        (
          SELECT count(*)::int FROM public.imovel_proprietarios ip
          JOIN public.imoveis i ON i.id = ip.imovel_id
          WHERE ip.pessoa_id = p.id AND ip.ativo = true AND i.deletado_em IS NULL
        ) AS imoveis
      FROM public.pessoas p
      JOIN public.pessoa_papeis pp ON pp.pessoa_id = p.id AND pp.papel = 'proprietario'
      LEFT JOIN public.pessoa_proprietario pr ON pr.pessoa_id = p.id
      WHERE p.deletado_em IS NULL
    `;

    const [totaisRes, topRes, bimestralRes] = await Promise.all([
      sql<{
        total: number;
        com_imovel: number;
        pendentes: number;
        um: number;
        dois_tres: number;
        quatro_mais: number;
        sem_telefone: number;
        sem_email: number;
        sem_dados_bancarios: number;
      }>`
        WITH b AS (${base})
        SELECT
          count(*)::int AS total,
          count(*) FILTER (WHERE imoveis > 0)::int AS com_imovel,
          count(*) FILTER (WHERE pendente)::int AS pendentes,
          count(*) FILTER (WHERE imoveis = 1)::int AS um,
          count(*) FILTER (WHERE imoveis BETWEEN 2 AND 3)::int AS dois_tres,
          count(*) FILTER (WHERE imoveis >= 4)::int AS quatro_mais,
          count(*) FILTER (WHERE coalesce(trim(telefone), '') = '')::int AS sem_telefone,
          count(*) FILTER (WHERE coalesce(trim(email), '') = '')::int AS sem_email,
          count(*) FILTER (
            WHERE coalesce(trim(pix_chave), '') = '' AND coalesce(trim(conta), '') = ''
          )::int AS sem_dados_bancarios
        FROM b
      `.execute(db),
      sql<{ id: number; codigo: string; nome: string; imoveis: number }>`
        WITH b AS (${base})
        SELECT id, codigo, nome, imoveis FROM b
        WHERE imoveis > 0
        ORDER BY imoveis DESC, nome ASC
        LIMIT 10
      `.execute(db),
      sql<{ coluna: string; quantidade: number }>`
        SELECT c.coluna, count(*)::int AS quantidade
        FROM public.negocios_cartoes c
        JOIN public.negocios_ciclos ci ON ci.id = c.ciclo_id AND ci.estado = 'aberto'
        GROUP BY c.coluna
      `.execute(db),
    ]);

    const t = totaisRes.rows[0];
    const total = t?.total ?? 0;
    const comImovel = t?.com_imovel ?? 0;
    const porColuna = Object.fromEntries(bimestralRes.rows.map((r) => [r.coluna, r.quantidade]));

    return {
      total: {
        proprietarios_total: total,
        com_imovel: comImovel,
        sem_imovel: total - comImovel,
        pendentes: t?.pendentes ?? 0,
        sem_telefone: t?.sem_telefone ?? 0,
        sem_email: t?.sem_email ?? 0,
        sem_dados_bancarios: t?.sem_dados_bancarios ?? 0,
      },
      distribuicao: [
        { faixa: "1 imóvel", quantidade: t?.um ?? 0 },
        { faixa: "2–3 imóveis", quantidade: t?.dois_tres ?? 0 },
        { faixa: "4+ imóveis", quantidade: t?.quatro_mais ?? 0 },
      ],
      top: topRes.rows,
      // null = nenhum ciclo bimestral aberto
      bimestral: bimestralRes.rows.length
        ? {
            atualizar: porColuna.atualizar ?? 0,
            contatado: porColuna.contatado ?? 0,
            atualizado: porColuna.atualizado ?? 0,
            retirado: porColuna.retirado ?? 0,
            invalido: porColuna.invalido ?? 0,
          }
        : null,
    };
  }
}
