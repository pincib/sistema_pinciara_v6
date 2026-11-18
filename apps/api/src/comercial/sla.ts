import { Inject, Injectable } from "@nestjs/common";
import { sql } from "kysely";
import { type AtorAuditoria, AuditoriaService } from "../nucleo/auditoria/auditoria.service.js";
import { RELOGIO_TOKEN, type Relogio } from "../shared-kernel/relogio.js";
import { LeadsRepository } from "./leads/leads.repository.js";
import {
  HORAS_PRIMEIRO_CONTATO,
  ordenarCorretoresRodizio,
  RodizioService,
  selecionarProximoCorretor,
} from "./rodizio.js";

export { HORAS_PRIMEIRO_CONTATO };

const MS_UMA_HORA = HORAS_PRIMEIRO_CONTATO * 60 * 60 * 1000;

export interface ResultadoProcessamentoSla {
  processados: number;
  reatribuidos: number;
  sem_alternativa: number;
}

@Injectable()
export class SlaService {
  constructor(
    @Inject(LeadsRepository) private readonly leadsRepo: LeadsRepository,
    @Inject(RodizioService) private readonly rodizio: RodizioService,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
  ) {}

  async processarVencidos(ator: AtorAuditoria = {}): Promise<ResultadoProcessamentoSla> {
    const db = this.leadsRepo.exigirBanco();
    const agora = this.relogio.agora();

    return db.transaction().execute(async (tx) => {
      await sql`SELECT pg_advisory_xact_lock(hashtext('comercial:sla:processar'))`.execute(tx);

      const vencidos = await tx
        .selectFrom("leads")
        .select(["id", "corretor_id", "data_limite_sla", "versao"])
        .where("deletado_em", "is", null)
        .where("tipo_registro", "=", "lead")
        .where("etapa", "not in", ["ganho", "perdido"])
        .where("data_primeiro_contato", "is", null)
        .where("status_sla", "=", "pendente")
        .where("data_limite_sla", "<=", agora)
        .orderBy("data_limite_sla", "asc")
        .orderBy("id", "asc")
        .forUpdate()
        .execute();

      if (vencidos.length === 0) {
        return { processados: 0, reatribuidos: 0, sem_alternativa: 0 };
      }

      const estado = await this.rodizio.obterEstadoRodizio(tx);
      const filaTrabalho = estado.fila.map((c) => ({ ...c }));
      const novoPrazo = new Date(agora.getTime() + MS_UMA_HORA);

      let reatribuidos = 0;
      let semAlternativa = 0;

      for (const lead of vencidos) {
        const ordenada = ordenarCorretoresRodizio(filaTrabalho);
        const proximo = selecionarProximoCorretor(ordenada, lead.corretor_id);

        if (!proximo) {
          await tx
            .updateTable("leads")
            .set({
              status_sla: "estourado",
              atualizado_em: agora,
            })
            .where("id", "=", lead.id)
            .execute();
          semAlternativa += 1;
          continue;
        }

        await this.leadsRepo.reatribuirCorretor(
          {
            id: lead.id,
            deCorretorId: lead.corretor_id,
            paraCorretorId: proximo.corretor_id,
            motivo: "SLA de 1 hora sem primeiro contato estourado",
            origem: "sla",
            autorUsuarioId: ator.usuarioId ?? null,
            novoStatusSla: "pendente",
            novoPrazoSla: novoPrazo,
          },
          tx,
        );

        const antigoNaFila = filaTrabalho.find((c) => c.corretor_id === lead.corretor_id);
        if (antigoNaFila && antigoNaFila.carga_aberta > 0) {
          antigoNaFila.carga_aberta -= 1;
        }
        const novoNaFila = filaTrabalho.find((c) => c.corretor_id === proximo.corretor_id);
        if (novoNaFila) {
          novoNaFila.carga_aberta += 1;
        }

        await this.auditoria.registrar(tx, {
          usuarioId: ator.usuarioId ?? null,
          ip: ator.ip ?? null,
          acao: "alterar",
          entidade: "lead",
          entidadeId: String(lead.id),
          antes: { corretor_id: lead.corretor_id, status_sla: "pendente" },
          depois: {
            corretor_id: proximo.corretor_id,
            origem: "sla",
            data_limite_sla: novoPrazo.toISOString(),
          },
        });

        reatribuidos += 1;
      }

      return {
        processados: vencidos.length,
        reatribuidos,
        sem_alternativa: semAlternativa,
      };
    });
  }
}
