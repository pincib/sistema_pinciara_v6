import { Inject, Injectable } from "@nestjs/common";
import type { FiltroRazaoInput, TipoRazao } from "@pinciara/shared";
import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import {
  type LancamentoRazaoEntrada,
  type RegistroRazaoDto,
  type ResultadoVerificacaoRazao,
  registrarLancamentoRazao,
  verificarCadeiaRazao,
} from "./razao.hash.js";

@Injectable()
export class RazaoService {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados>,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
  ) {}

  async registrar(
    tx: Transaction<BancoDados>,
    entrada: LancamentoRazaoEntrada,
  ): Promise<RegistroRazaoDto> {
    return registrarLancamentoRazao(tx, {
      ...entrada,
      criadoEm: entrada.criadoEm ?? this.relogio.agora(),
    });
  }

  async verificarCadeia(): Promise<ResultadoVerificacaoRazao> {
    return verificarCadeiaRazao(this.db);
  }

  async listar(filtros: FiltroRazaoInput): Promise<{
    dados: RegistroRazaoDto[];
    pagina: number;
    limite: number;
    total: number;
    saldo_atual_centavos: string;
  }> {
    const aplicar = <T extends ReturnType<typeof this.db.selectFrom<"razao">>>(qb: T) => {
      let q = qb;
      if (filtros.competencia) {
        q = q.where("competencia", "=", filtros.competencia) as T;
      }
      if (filtros.tipo) {
        q = q.where("tipo", "=", filtros.tipo) as T;
      }
      return q;
    };

    const [contagem, ultimoSaldo, linhas] = await Promise.all([
      aplicar(this.db.selectFrom("razao"))
        .select(sql<number>`count(*)::int`.as("total"))
        .executeTakeFirst(),
      this.db
        .selectFrom("razao")
        .select("saldo_acumulado_centavos")
        .orderBy("seq", "desc")
        .limit(1)
        .executeTakeFirst(),
      aplicar(this.db.selectFrom("razao"))
        .selectAll()
        .orderBy("seq", "desc")
        .limit(filtros.limite)
        .offset((filtros.pagina - 1) * filtros.limite)
        .execute(),
    ]);

    return {
      dados: linhas.map((r) => ({
        id: r.id.toString(),
        seq: r.seq.toString(),
        data: r.data,
        competencia: r.competencia,
        tipo: r.tipo as TipoRazao,
        categoria: r.categoria,
        valor_centavos: r.valor_centavos.toString(),
        saldo_acumulado_centavos: r.saldo_acumulado_centavos.toString(),
        referencia_tipo: r.referencia_tipo,
        referencia_id: r.referencia_id !== null ? r.referencia_id.toString() : null,
        descricao: r.descricao,
        criado_em: r.criado_em.toISOString(),
        hash_anterior: r.hash_anterior,
        hash: r.hash,
      })),
      pagina: filtros.pagina,
      limite: filtros.limite,
      total: contagem?.total ?? 0,
      saldo_atual_centavos: ultimoSaldo ? ultimoSaldo.saldo_acumulado_centavos.toString() : "0",
    };
  }
}
