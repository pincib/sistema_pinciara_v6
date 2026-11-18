import { Inject, Injectable } from "@nestjs/common";
import { DominioErro } from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";

export interface CorretorCarga {
  corretor_id: number;
  nome: string;
  carga_aberta: number;
  usuario_id: number | null;
}

export interface CorretorInativoRodizio {
  corretor_id: number;
  nome: string;
  motivo: "cadastro_pendente" | "usuario_inativo" | "perfil_nao_comercial";
}

export interface LeadAguardandoContatoDto {
  lead_id: number;
  codigo: string;
  nome: string;
  corretor_id: number | null;
  status_sla: "pendente" | "cumprido" | "estourado";
  data_limite_sla: string | null;
}

export interface EstadoRodizioDto {
  regra: {
    criterio: "menor_carga_em_aberto";
    desempate: "menor_id";
    horas_primeiro_contato: number;
  };
  fila: CorretorCarga[];
  inativos: CorretorInativoRodizio[];
  aguardando_primeiro_contato: LeadAguardandoContatoDto[];
}

export function ordenarCorretoresRodizio(lista: readonly CorretorCarga[]): CorretorCarga[] {
  return [...lista].sort(
    (a, b) => a.carga_aberta - b.carga_aberta || a.corretor_id - b.corretor_id,
  );
}

export function selecionarProximoCorretor(
  filaOrdenada: readonly CorretorCarga[],
  excluirCorretorId?: number | null,
): CorretorCarga | null {
  for (const item of filaOrdenada) {
    if (
      excluirCorretorId !== undefined &&
      excluirCorretorId !== null &&
      item.corretor_id === excluirCorretorId
    ) {
      continue;
    }
    return item;
  }
  return null;
}

export const HORAS_PRIMEIRO_CONTATO = 1;

@Injectable()
export class RodizioService {
  constructor(@Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados> | null) {}

  async obterEstadoRodizio(
    executor?: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<EstadoRodizioDto> {
    const conn = executor ?? this.db;
    if (!conn) {
      throw new DominioErro("ERRO_INTERNO", "Banco de dados indisponível");
    }

    const corretoresRows = await conn
      .selectFrom("pessoas as p")
      .innerJoin("pessoa_papeis as pp", "pp.pessoa_id", "p.id")
      .leftJoin("pessoa_corretor as pc", "pc.pessoa_id", "p.id")
      .leftJoin("usuarios as u", "u.id", "pc.usuario_id")
      .select([
        "p.id as corretor_id",
        "p.nome",
        "p.pendente",
        "pc.usuario_id",
        "u.ativo as usuario_ativo",
        "u.deletado_em as usuario_deletado_em",
        "u.perfil as usuario_perfil",
      ])
      .where("pp.papel", "=", "corretor")
      .where("p.deletado_em", "is", null)
      .execute();

    const cargasRows = await conn
      .selectFrom("leads")
      .select(["corretor_id", sql<number>`count(*)::int`.as("qtd")])
      .where("deletado_em", "is", null)
      .where("tipo_registro", "=", "lead")
      .where("etapa", "not in", ["ganho", "perdido"])
      .where("corretor_id", "is not", null)
      .groupBy("corretor_id")
      .execute();

    const mapaCargas = new Map<number, number>();
    for (const c of cargasRows) {
      if (c.corretor_id !== null) {
        mapaCargas.set(c.corretor_id, c.qtd);
      }
    }

    const elegiveis: CorretorCarga[] = [];
    const inativos: CorretorInativoRodizio[] = [];

    for (const c of corretoresRows) {
      if (c.pendente) {
        inativos.push({
          corretor_id: c.corretor_id,
          nome: c.nome,
          motivo: "cadastro_pendente",
        });
        continue;
      }
      if (c.usuario_id !== null) {
        if (!c.usuario_ativo || c.usuario_deletado_em !== null) {
          inativos.push({
            corretor_id: c.corretor_id,
            nome: c.nome,
            motivo: "usuario_inativo",
          });
          continue;
        }
        if (c.usuario_perfil !== "comercial" && c.usuario_perfil !== "gestor") {
          inativos.push({
            corretor_id: c.corretor_id,
            nome: c.nome,
            motivo: "perfil_nao_comercial",
          });
          continue;
        }
      }

      elegiveis.push({
        corretor_id: c.corretor_id,
        nome: c.nome,
        carga_aberta: mapaCargas.get(c.corretor_id) ?? 0,
        usuario_id: c.usuario_id,
      });
    }

    const aguardandoRows = await conn
      .selectFrom("leads")
      .select(["id", "codigo", "nome", "corretor_id", "status_sla", "data_limite_sla"])
      .where("deletado_em", "is", null)
      .where("tipo_registro", "=", "lead")
      .where("etapa", "not in", ["ganho", "perdido"])
      .where("data_primeiro_contato", "is", null)
      .orderBy("data_limite_sla", "asc")
      .orderBy("id", "asc")
      .execute();

    return {
      regra: {
        criterio: "menor_carga_em_aberto",
        desempate: "menor_id",
        horas_primeiro_contato: HORAS_PRIMEIRO_CONTATO,
      },
      fila: ordenarCorretoresRodizio(elegiveis),
      inativos,
      aguardando_primeiro_contato: aguardandoRows.map((l) => ({
        lead_id: l.id,
        codigo: l.codigo,
        nome: l.nome,
        corretor_id: l.corretor_id,
        status_sla: l.status_sla,
        data_limite_sla: l.data_limite_sla ? l.data_limite_sla.toISOString() : null,
      })),
    };
  }
}
