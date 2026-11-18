import { Inject, Injectable } from "@nestjs/common";
import { DominioErro, type PerfilUsuario } from "@pinciara/shared";
import { sql, type Transaction } from "kysely";
import type { BancoDados } from "../../db/types.js";
import type { AtorAuditoria } from "../nucleo/auditoria/auditoria.service.js";
import type { RequisicaoAutenticada } from "../nucleo/auth/sessao.guard.js";
import { PermissoesService } from "../nucleo/perfis/permissoes.service.js";

export interface AtorComercial extends AtorAuditoria {
  perfil?: PerfilUsuario | null;
  email?: string | null;
}

export function atorComercialDe(req: RequisicaoAutenticada): AtorComercial {
  return {
    usuarioId: req.usuario?.id ?? null,
    perfil: req.usuario?.perfil ?? null,
    email: req.usuario?.email ?? null,
    ip: req.ip ?? null,
  };
}

export function podeEscreverNoLead(params: {
  usuarioId?: number | null;
  podeGerenciarComercial: boolean;
  leadCorretorId: number | null;
  corretoresDoUsuario: readonly number[];
}): boolean {
  if (params.podeGerenciarComercial) {
    return true;
  }
  if (!params.usuarioId) {
    return true;
  }
  if (params.leadCorretorId === null) {
    return true;
  }
  return params.corretoresDoUsuario.includes(params.leadCorretorId);
}

@Injectable()
export class LeadPolicy {
  constructor(@Inject(PermissoesService) private readonly permissoes: PermissoesService) {}

  async listarCorretoresDoUsuario(
    usuarioId: number,
    email: string | null | undefined,
    tx: Transaction<BancoDados>,
  ): Promise<number[]> {
    const emailLower = email?.trim().toLowerCase() ?? "";
    const rows = await tx
      .selectFrom("pessoas as p")
      .innerJoin("pessoa_papeis as pp", "pp.pessoa_id", "p.id")
      .leftJoin("pessoa_corretor as pc", "pc.pessoa_id", "p.id")
      .select("p.id")
      .where("pp.papel", "=", "corretor")
      .where("p.deletado_em", "is", null)
      .where((eb) =>
        eb.or([
          eb("pc.usuario_id", "=", usuarioId),
          ...(emailLower
            ? [
                eb.and([
                  eb("pc.usuario_id", "is", null),
                  eb(sql<string>`lower(coalesce(p.email, ''))`, "=", emailLower),
                ]),
              ]
            : []),
        ]),
      )
      .execute();

    return rows.map((r) => r.id);
  }

  async exigirPermissaoEscritaLead(
    ator: AtorComercial,
    leadCorretorId: number | null,
    tx: Transaction<BancoDados>,
  ): Promise<void> {
    if (!ator.usuarioId && !ator.perfil) {
      return;
    }

    const podeGerenciar =
      ator.perfil === "gestor" ||
      (ator.perfil
        ? await this.permissoes.temPermissao(ator.perfil, "comercial", "gerenciar")
        : false);

    if (podeGerenciar) {
      return;
    }

    const corretoresDoUsuario = ator.usuarioId
      ? await this.listarCorretoresDoUsuario(ator.usuarioId, ator.email, tx)
      : [];

    const permitido = podeEscreverNoLead({
      usuarioId: ator.usuarioId ?? null,
      podeGerenciarComercial: false,
      leadCorretorId,
      corretoresDoUsuario,
    });

    if (!permitido) {
      throw new DominioErro(
        "SEM_PERMISSAO",
        "Apenas o corretor responsável ou gestor pode alterar este lead",
      );
    }
  }

  async exigirPermissaoEscritaPorFollowUp(
    ator: AtorComercial,
    followUpId: number,
    tx: Transaction<BancoDados>,
  ): Promise<void> {
    const row = await tx
      .selectFrom("lead_followups as f")
      .innerJoin("leads as l", "l.id", "f.lead_id")
      .select(["l.id", "l.corretor_id"])
      .where("f.id", "=", followUpId)
      .where("l.deletado_em", "is", null)
      .forUpdate()
      .executeTakeFirst();

    if (!row) {
      throw new DominioErro("NAO_ENCONTRADO", "Follow-up não encontrado");
    }

    await this.exigirPermissaoEscritaLead(ator, row.corretor_id, tx);
  }
}
