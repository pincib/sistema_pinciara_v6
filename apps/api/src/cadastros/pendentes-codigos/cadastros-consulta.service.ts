import { Inject, Injectable } from "@nestjs/common";
import { type ItemBuscaGlobalDto, mascararCpfCnpj } from "@pinciara/shared";
import { BuscaService, type ContextoBuscaUsuario } from "../../nucleo/busca/busca.service.js";
import { ImoveisRepository } from "../imoveis/imoveis.repository.js";
import { PessoasRepository } from "../pessoas/pessoas.repository.js";

export interface ItemFilaPendenteDto {
  entidade: "pessoa" | "imovel";
  id: number;
  codigo: string;
  titulo: string;
  subtitulo: string;
  versao: number;
  pendencias: string[];
  criado_em: string;
  rota: string;
}

@Injectable()
export class CadastrosConsultaService {
  constructor(
    @Inject(PessoasRepository) private readonly pessoasRepo: PessoasRepository,
    @Inject(ImoveisRepository) private readonly imoveisRepo: ImoveisRepository,
    @Inject(BuscaService) private readonly busca: BuscaService,
  ) {}

  async listarPendentes(): Promise<{
    dados: ItemFilaPendenteDto[];
    total: number;
  }> {
    const [pessoasPend, imoveisPend] = await Promise.all([
      this.pessoasRepo.listarPendentes(),
      this.imoveisRepo.listarPendentes(),
    ]);

    const dados: ItemFilaPendenteDto[] = [];

    for (const p of pessoasPend) {
      const pendencias: string[] = [];
      if (!p.cpf_cnpj) {
        pendencias.push("CPF/CNPJ obrigatório ausente");
      }
      if (!p.telefone && !p.email) {
        pendencias.push("Ao menos um contato válido obrigatório");
      }
      if (pendencias.length === 0) {
        pendencias.push("Aguardando revisão e conclusão manual");
      }
      dados.push({
        entidade: "pessoa",
        id: p.id,
        codigo: p.codigo,
        titulo: p.nome,
        subtitulo: [p.papel_principal, p.cpf_cnpj ? mascararCpfCnpj(p.cpf_cnpj) : null]
          .filter(Boolean)
          .join(" • "),
        versao: p.versao,
        pendencias,
        criado_em: p.criado_em.toISOString(),
        rota: `/cadastros/pessoas/${p.id}`,
      });
    }

    for (const im of imoveisPend) {
      dados.push({
        entidade: "imovel",
        id: im.id,
        codigo: im.codigo,
        titulo: `${im.codigo} — ${im.logradouro}, ${im.numero}`,
        subtitulo: `${im.tipo_imovel} • ${im.cidade}`,
        versao: im.versao,
        pendencias: ["Aguardando revisão e conclusão manual"],
        criado_em: im.criado_em.toISOString(),
        rota: `/cadastros/imoveis/${im.id}`,
      });
    }

    dados.sort((a, b) => b.criado_em.localeCompare(a.criado_em));

    return { dados, total: dados.length };
  }

  async buscarPorCodigo(
    codigo: string,
    ctx: ContextoBuscaUsuario,
  ): Promise<{
    codigo: string;
    encontrado: boolean;
    total: number;
    principal: ItemBuscaGlobalDto | null;
    dados: ItemBuscaGlobalDto[];
  }> {
    const codigoNorm = codigo.trim().toUpperCase();
    const dados = await this.busca.buscarPorCodigo(codigoNorm, ctx);
    return {
      codigo: codigoNorm,
      encontrado: dados.length > 0,
      total: dados.length,
      principal: dados[0] ?? null,
      dados,
    };
  }
}
