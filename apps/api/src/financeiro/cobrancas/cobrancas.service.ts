import { Inject, Injectable } from "@nestjs/common";
import {
  type AdicionarRubricaInput,
  calcularDataVencimentoBase,
  DominioErro,
  type FiltroCobrancasInput,
  ultimoDiaDoMes,
} from "@pinciara/shared";
import { type AtorAuditoria, AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { FeriadosService } from "../feriados/feriados.service.js";
import { type CobrancaDto, CobrancasRepository } from "./cobrancas.repository.js";
import { calcularAluguelProRataCompetencia } from "./pro-rata.js";

@Injectable()
export class CobrancasService {
  constructor(
    @Inject(CobrancasRepository) private readonly repo: CobrancasRepository,
    @Inject(FeriadosService) private readonly feriados: FeriadosService,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  async listar(filtros: FiltroCobrancasInput) {
    return this.repo.listar(filtros);
  }

  async buscarPorId(id: number): Promise<CobrancaDto> {
    const cobranca = await this.repo.buscarPorId(id);
    if (!cobranca) {
      throw new DominioErro("NAO_ENCONTRADO", "Cobrança não encontrada");
    }
    return cobranca;
  }

  async gerarPorCompetencia(competencia: string, ator: AtorAuditoria = {}) {
    const [anoStr = "2026", mesStr = "01"] = competencia.split("-");
    const diasMes = ultimoDiaDoMes(Number.parseInt(anoStr, 10), Number.parseInt(mesStr, 10));
    const mesInicio = `${competencia}-01`;
    const mesFim = `${competencia}-${String(diasMes).padStart(2, "0")}`;

    const db = this.repo.exigirBanco();
    const contratos = await this.repo.listarContratosElegiveisCompetencia(mesInicio, mesFim, db);

    let criadas = 0;
    let existentes = 0;
    const cobrancasIds: number[] = [];

    for (const ct of contratos) {
      const prop = calcularAluguelProRataCompetencia({
        aluguelCentavos: ct.aluguel_centavos,
        inicioContratoIso: ct.inicio,
        fimContratoIso: ct.fim,
        competencia,
      });
      if (!prop) {
        continue;
      }

      const vencimentoBase = calcularDataVencimentoBase(competencia, ct.dia_vencimento);
      const vencimentoEfetivo = await this.feriados.calcularVencimentoEfetivoDb(
        competencia,
        ct.dia_vencimento,
      );

      const res = await db.transaction().execute((tx) =>
        this.repo.tentarInserirCobrancaIdempotente(
          {
            contratoId: ct.id,
            competencia,
            vencimentoBase,
            vencimentoEfetivo,
            valorAluguelCentavos: prop.valorCentavos,
            proRata: prop.proRata,
            diasVigencia: prop.diasVigencia,
            diasMes: prop.diasMes,
            criadoPor: ator.usuarioId ?? null,
          },
          tx,
        ),
      );

      if (res.criada) {
        criadas += 1;
      } else {
        existentes += 1;
      }
      cobrancasIds.push(res.id);
    }

    await db.transaction().execute((tx) =>
      this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "geracao_cobrancas",
        entidadeId: competencia,
        antes: null,
        depois: { competencia, criadas, existentes, total: criadas + existentes },
      }),
    );

    return {
      competencia,
      criadas,
      existentes,
      total: cobrancasIds.length,
      cobrancasIds,
    };
  }

  async adicionarRubrica(
    cobrancaId: number,
    dados: AdicionarRubricaInput,
    ator: AtorAuditoria = {},
  ): Promise<CobrancaDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarPorId(cobrancaId, tx, true);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Cobrança não encontrada");
      }
      if (atual.status !== "aberta" && atual.status !== "atrasada") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Rubricas só podem ser incluídas em cobranças abertas ou atrasadas (antes do pagamento)",
        );
      }

      const atualizada = await this.repo.adicionarRubricaERecalcularTotal(
        cobrancaId,
        {
          ...dados,
          criadoPor: ator.usuarioId ?? null,
        },
        tx,
      );

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "cobranca",
        entidadeId: cobrancaId,
        antes: { valor_nominal_centavos: atual.valor_nominal_centavos, itens: atual.itens.length },
        depois: {
          valor_nominal_centavos: atualizada.valor_nominal_centavos,
          itens: atualizada.itens.length,
          rubrica_tipo: dados.tipo,
        },
      });

      return atualizada;
    });
  }
}
