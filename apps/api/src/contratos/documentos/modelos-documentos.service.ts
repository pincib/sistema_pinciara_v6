import { Inject, Injectable } from "@nestjs/common";
import {
  type AtualizarModeloContratoInput,
  DominioErro,
  formatarPontosBase,
  formatarReais,
  mascararCpfCnpj,
} from "@pinciara/shared";
import { type AtorAuditoria, AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import {
  type ModeloContratoDto,
  ModelosDocumentosRepository,
} from "./modelos-documentos.repository.js";
import { gerarPdfDocumentoTexto, renderizarTextoModelo } from "./renderizador-modelo.js";

@Injectable()
export class ModelosDocumentosService {
  constructor(
    @Inject(ModelosDocumentosRepository) private readonly repo: ModelosDocumentosRepository,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  async listarModelos() {
    const dados = await this.repo.listarModelos();
    return { dados, total: dados.length };
  }

  async atualizarModelo(
    modeloId: number,
    dados: AtualizarModeloContratoInput,
    ator: AtorAuditoria = {},
  ): Promise<ModeloContratoDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const atual = await this.repo.buscarModelo(modeloId, tx, true);
      if (!atual) {
        throw new DominioErro("NAO_ENCONTRADO", "Modelo de contrato não encontrado");
      }

      const tituloFinal = dados.titulo ?? atual.titulo;
      const textoFinal = dados.restaurar_original
        ? atual.texto_original
        : (dados.texto ?? atual.texto);
      const novaVersao = atual.versao_atual + 1;

      const atualizado = await this.repo.criarNovaVersao(
        modeloId,
        novaVersao,
        tituloFinal,
        textoFinal,
        ator.usuarioId ?? null,
        tx,
      );

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "modelo_contrato",
        entidadeId: modeloId,
        antes: { versao_atual: atual.versao_atual, titulo: atual.titulo },
        depois: {
          versao_atual: atualizado.versao_atual,
          titulo: atualizado.titulo,
          restaurar_original: dados.restaurar_original,
        },
      });

      return atualizado;
    });
  }

  async gerarModeloContratoPdf(
    contratoId: number,
    modeloId?: number,
  ): Promise<{
    buffer: Buffer;
    nomeArquivo: string;
  }> {
    const dados = await this.repo.buscarDadosCompletosContratoParaDocumento(contratoId);
    if (!dados) {
      throw new DominioErro("NAO_ENCONTRADO", "Contrato não encontrado");
    }
    const modelo = await this.repo.buscarModelo(modeloId);
    if (!modelo) {
      throw new DominioErro("NAO_ENCONTRADO", "Modelo de contrato não encontrado");
    }

    const { contrato, imovel, proprietarios, inquilinos, garantias } = dados;

    const endPartes = imovel
      ? [
          `${imovel.logradouro}, ${imovel.numero}`,
          imovel.complemento,
          imovel.bairro,
          `${imovel.cidade}/${imovel.estado}`,
          `CEP ${imovel.cep}`,
        ].filter(Boolean)
      : [];

    const propResumo = proprietarios
      .map(
        (p) =>
          `${p.nome}${p.cpf_cnpj ? ` (${mascararCpfCnpj(p.cpf_cnpj)})` : ""} [${formatarPontosBase(p.cota_pb)}]`,
      )
      .join("; ");

    const inqResumo = inquilinos
      .map(
        (i) =>
          `${i.nome}${i.cpf_cnpj ? ` (${mascararCpfCnpj(i.cpf_cnpj)})` : ""} [${formatarPontosBase(i.cota_pb)}]`,
      )
      .join("; ");

    const garResumo = garantias
      .map(
        (g) =>
          `${g.tipo} (${g.status})${g.valor_centavos !== null ? ` — ${formatarReais(g.valor_centavos)}` : ""}`,
      )
      .join("; ");

    const textoPreenchido = renderizarTextoModelo(modelo.texto, {
      contrato_codigo: contrato.codigo,
      imovel_codigo: imovel?.codigo ?? null,
      imovel_endereco: endPartes.join(" - "),
      tipo_locacao: contrato.tipo_locacao,
      inicio: contrato.inicio,
      fim: contrato.fim,
      data_base: contrato.data_base,
      dia_vencimento: String(contrato.dia_vencimento),
      aluguel_formatado: formatarReais(contrato.aluguel_centavos),
      taxa_adm_formatada: formatarPontosBase(contrato.taxa_adm_pb),
      indice_reajuste: contrato.indice_reajuste,
      multa_rescisao_meses: String(contrato.multa_rescisao_meses),
      proprietarios_nomes: propResumo,
      inquilinos_nomes: inqResumo,
      garantia_resumo: garResumo,
      observacoes: contrato.observacoes,
    });

    const buffer = await gerarPdfDocumentoTexto(
      `${modelo.titulo} — ${contrato.codigo}`,
      `Versão ${modelo.versao_atual} do modelo • Gerado em ${new Date().toISOString()}`,
      textoPreenchido,
    );

    return {
      buffer,
      nomeArquivo: `contrato-${contrato.codigo}.pdf`,
    };
  }

  async gerarCartaReajustePdf(
    contratoId: number,
    reajusteId: number,
  ): Promise<{ buffer: Buffer; nomeArquivo: string }> {
    const dados = await this.repo.buscarDadosCompletosContratoParaDocumento(contratoId);
    if (!dados) {
      throw new DominioErro("NAO_ENCONTRADO", "Contrato não encontrado");
    }
    const reajuste = await this.repo.buscarReajusteDoContrato(contratoId, reajusteId);
    if (!reajuste) {
      throw new DominioErro("NAO_ENCONTRADO", "Reajuste não encontrado para este contrato");
    }

    const { contrato, imovel, inquilinos } = dados;
    const inqNomes = inquilinos.map((i) => i.nome).join(", ") || "Locatário(a)";
    const endereco = imovel
      ? `${imovel.logradouro}, ${imovel.numero} — ${imovel.cidade}/${imovel.estado}`
      : "";

    const corpo = [
      `Prezado(a) ${inqNomes},`,
      "",
      `Comunicamos o reajuste contratual referente ao contrato ${contrato.codigo}, imóvel ${imovel?.codigo ?? ""} (${endereco}).`,
      "",
      `Índice aplicado: ${reajuste.indice}`,
      `Competência: ${reajuste.competencia} (Data-aniversário: ${reajuste.data_aniversario})`,
      `Variação do índice: ${formatarPontosBase(reajuste.variacao_indice_pb)}`,
      `Variação aplicada: ${formatarPontosBase(reajuste.variacao_aplicada_pb)}${reajuste.deflacao_bloqueada ? " (proteção contra deflação aplicada)" : ""}`,
      `Aluguel anterior: ${formatarReais(reajuste.aluguel_anterior_centavos)}`,
      `Novo aluguel reajustado: ${formatarReais(reajuste.aluguel_reajustado_centavos)}`,
      "",
      "Atenciosamente,",
      "Administração Pinciara",
    ].join("\n");

    const buffer = await gerarPdfDocumentoTexto(
      `Carta de Reajuste — Contrato ${contrato.codigo}`,
      `Reajuste #${reajuste.id} • Competência ${reajuste.competencia}`,
      corpo,
    );

    return {
      buffer,
      nomeArquivo: `carta-reajuste-${contrato.codigo}-${reajuste.competencia}.pdf`,
    };
  }
}
