import { Inject, Injectable } from "@nestjs/common";
import {
  type AtualizarFeriadosInput,
  calcularVencimentoEfetivo,
  somarDias,
  somarDiasUteis,
} from "@pinciara/shared";
import type { Kysely, Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { type AtorAuditoria, AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { FeriadosRepository } from "./feriados.repository.js";

@Injectable()
export class FeriadosService {
  constructor(
    @Inject(FeriadosRepository) private readonly repo: FeriadosRepository,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  async listar(ano?: number) {
    const dados = await this.repo.listar(ano);
    return { ano: ano ?? null, dados, total: dados.length };
  }

  async atualizar(dados: AtualizarFeriadosInput, ator: AtorAuditoria = {}) {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const antes = await this.repo.listar(dados.ano, tx);
      const atualizados = await this.repo.substituirOuAtualizar(dados.ano, dados.feriados, tx);

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "feriados",
        entidadeId: dados.ano ? String(dados.ano) : "lote",
        antes: { total: antes.length },
        depois: { total: atualizados.length },
      });

      return { ano: dados.ano ?? null, dados: atualizados, total: atualizados.length };
    });
  }

  async calcularVencimentoEfetivoDb(
    competencia: string,
    diaVencimento: number,
    conn?: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<string> {
    const inicio = `${competencia}-01`;
    const fim = somarDias(inicio, 45);
    const feriados = await this.repo.listarDatasIntervalo(inicio, fim, conn);
    return calcularVencimentoEfetivo(competencia, diaVencimento, feriados);
  }

  async somarDiasUteisDb(
    dataInicioIso: string,
    diasUteis: number,
    conn?: Kysely<BancoDados> | Transaction<BancoDados>,
  ): Promise<string> {
    const fim = somarDias(dataInicioIso, Math.max(30, diasUteis * 4));
    const feriados = await this.repo.listarDatasIntervalo(dataInicioIso, fim, conn);
    return somarDiasUteis(dataInicioIso, diasUteis, feriados);
  }
}
