import { Inject, Injectable } from "@nestjs/common";
import {
  DominioErro,
  dataHojeSaoPaulo,
  type MarcarGradeInput,
  ultimoDiaDoMes,
} from "@pinciara/shared";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { type AtorAuditoria, AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";

export interface CelulaGradeDto {
  competencia: string;
  status: string;
  cobranca_id: number | null;
  valor_nominal_centavos: string | null;
  vencimento_efetivo: string | null;
  marca_manual: string | null;
  vigente_no_mes: boolean;
}

export interface LinhaGradeDto {
  contrato_id: number;
  contrato_codigo: string;
  imovel_id: number;
  imovel_codigo: string;
  status_contrato: string;
  inquilino_principal: string | null;
  aluguel_centavos: string;
  meses: CelulaGradeDto[];
}

@Injectable()
export class GradeService {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados>,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  async obterGrade(anoParam?: number): Promise<{ ano: number; linhas: LinhaGradeDto[] }> {
    const hojeIso = dataHojeSaoPaulo(this.relogio.agora());
    const ano = anoParam ?? Number.parseInt(hojeIso.slice(0, 4), 10);
    const anoInicio = `${ano}-01-01`;
    const anoFim = `${ano}-12-31`;
    const compPrefixo = `${ano}-%`;

    const contratos = await this.db
      .selectFrom("contratos as c")
      .innerJoin("imoveis as i", "i.id", "c.imovel_id")
      .select([
        "c.id",
        "c.codigo as contrato_codigo",
        "c.imovel_id",
        "i.codigo as imovel_codigo",
        "c.status",
        "c.inicio",
        "c.fim",
        "c.aluguel_centavos",
      ])
      .where("c.deletado_em", "is", null)
      .where("c.status", "in", ["ativo", "em_renovacao", "encerrado", "rescindido"])
      .where("c.inicio", "<=", anoFim)
      .where("c.fim", ">=", anoInicio)
      .orderBy("c.codigo", "asc")
      .execute();

    if (contratos.length === 0) {
      return { ano, linhas: [] };
    }

    const contratoIds = contratos.map((c) => c.id);

    const [cobrancasRows, marcasRows, inquilinosRows] = await Promise.all([
      this.db
        .selectFrom("cobrancas")
        .select([
          "id",
          "contrato_id",
          "competencia",
          "status",
          "vencimento_efetivo",
          "valor_nominal_centavos",
        ])
        .where("contrato_id", "in", contratoIds)
        .where(sql<boolean>`competencia LIKE ${compPrefixo}`, "=", true)
        .execute(),
      this.db
        .selectFrom("grade_marcas")
        .select(["contrato_id", "competencia", "marca"])
        .where("contrato_id", "in", contratoIds)
        .where(sql<boolean>`competencia LIKE ${compPrefixo}`, "=", true)
        .execute(),
      this.db
        .selectFrom("contrato_inquilinos as ci")
        .innerJoin("pessoas as p", "p.id", "ci.pessoa_id")
        .select(["ci.contrato_id", "p.nome", "ci.cota_pb"])
        .where("ci.contrato_id", "in", contratoIds)
        .where("ci.ativo", "=", true)
        .orderBy("ci.cota_pb", "desc")
        .execute(),
    ]);

    const cobrancaPorChave = new Map(
      cobrancasRows.map((cb) => [`${cb.contrato_id}:${cb.competencia}`, cb]),
    );
    const marcaPorChave = new Map(
      marcasRows.map((m) => [`${m.contrato_id}:${m.competencia}`, m.marca]),
    );
    const inquilinoPorContrato = new Map<number, string>();
    for (const row of inquilinosRows) {
      if (!inquilinoPorContrato.has(row.contrato_id)) {
        inquilinoPorContrato.set(row.contrato_id, row.nome);
      }
    }

    const linhas: LinhaGradeDto[] = contratos.map((ct) => {
      const meses: CelulaGradeDto[] = [];
      for (let m = 1; m <= 12; m++) {
        const comp = `${ano}-${String(m).padStart(2, "0")}`;
        const mesInicio = `${comp}-01`;
        const mesFim = `${comp}-${String(ultimoDiaDoMes(ano, m)).padStart(2, "0")}`;
        const vigenteNoMes = ct.inicio <= mesFim && ct.fim >= mesInicio;
        const chave = `${ct.id}:${comp}`;
        const cb = cobrancaPorChave.get(chave);

        if (cb) {
          let statusDerivado: string;
          if (cb.status === "paga") {
            statusDerivado = "PG";
          } else if (cb.status === "cancelada") {
            statusDerivado = "NT";
          } else if (cb.status === "atrasada" || cb.vencimento_efetivo < hojeIso) {
            statusDerivado = "atrasado";
          } else {
            statusDerivado = "aberto";
          }

          meses.push({
            competencia: comp,
            status: statusDerivado,
            cobranca_id: cb.id,
            valor_nominal_centavos: cb.valor_nominal_centavos.toString(),
            vencimento_efetivo: cb.vencimento_efetivo,
            marca_manual: null,
            vigente_no_mes: vigenteNoMes,
          });
        } else {
          const marca = marcaPorChave.get(chave) ?? null;
          meses.push({
            competencia: comp,
            status: marca ?? (vigenteNoMes ? "sem_cobranca" : "NT"),
            cobranca_id: null,
            valor_nominal_centavos: null,
            vencimento_efetivo: null,
            marca_manual: marca,
            vigente_no_mes: vigenteNoMes,
          });
        }
      }

      return {
        contrato_id: ct.id,
        contrato_codigo: ct.contrato_codigo,
        imovel_id: ct.imovel_id,
        imovel_codigo: ct.imovel_codigo,
        status_contrato: ct.status,
        inquilino_principal: inquilinoPorContrato.get(ct.id) ?? null,
        aluguel_centavos: ct.aluguel_centavos.toString(),
        meses,
      };
    });

    return { ano, linhas };
  }

  async marcarCelula(dados: MarcarGradeInput, ator: AtorAuditoria) {
    return this.db.transaction().execute(async (tx) => {
      const contrato = await tx
        .selectFrom("contratos")
        .select("id")
        .where("id", "=", dados.contrato_id)
        .where("deletado_em", "is", null)
        .executeTakeFirst();
      if (!contrato) {
        throw new DominioErro("NAO_ENCONTRADO", "Contrato não encontrado");
      }

      const cobrancaExistente = await tx
        .selectFrom("cobrancas")
        .select(["id", "status"])
        .where("contrato_id", "=", dados.contrato_id)
        .where("competencia", "=", dados.competencia)
        .executeTakeFirst();

      if (cobrancaExistente) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Não é possível aplicar marca manual em competência que já possui cobrança gerada",
        );
      }

      if (dados.marca === null) {
        await tx
          .deleteFrom("grade_marcas")
          .where("contrato_id", "=", dados.contrato_id)
          .where("competencia", "=", dados.competencia)
          .execute();
        return { contrato_id: dados.contrato_id, competencia: dados.competencia, marca: null };
      }

      const salvo = await sql<{ id: number; marca: string }>`
        INSERT INTO public.grade_marcas (contrato_id, competencia, marca, observacao, marcado_por)
        VALUES (${dados.contrato_id}, ${dados.competencia}, ${dados.marca}, ${dados.observacao ?? null}, ${ator.usuarioId ?? null})
        ON CONFLICT (contrato_id, competencia)
        DO UPDATE SET
          marca = EXCLUDED.marca,
          observacao = EXCLUDED.observacao,
          marcado_por = EXCLUDED.marcado_por,
          atualizado_em = now()
        RETURNING id, marca
      `.execute(tx);

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId,
        ip: ator.ip,
        acao: "alterar",
        entidade: "grade_marca",
        entidadeId: `${dados.contrato_id}:${dados.competencia}`,
        depois: {
          contrato_id: dados.contrato_id,
          competencia: dados.competencia,
          marca: dados.marca,
        },
      });

      return {
        id: salvo.rows[0]?.id ?? 0,
        contrato_id: dados.contrato_id,
        competencia: dados.competencia,
        marca: dados.marca,
      };
    });
  }
}
