import { createHash, randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import {
  type CriarImovelInput,
  CriarImovelSchema,
  type CriarLoteImportacaoInput,
  type CriarPessoaInput,
  CriarPessoaSchema,
  converterReaisParaCentavos,
  DominioErro,
  type EntidadeImportacao,
  type MapeamentoImportacaoInput,
  type StatusLoteImportacao,
  somenteDigitos,
  TIPOS_IMOVEL,
} from "@pinciara/shared";
import type { Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { type AtorAuditoria, AuditoriaService } from "../../nucleo/auditoria/auditoria.service.js";
import { ImoveisRepository } from "../imoveis/imoveis.repository.js";
import { ImoveisService } from "../imoveis/imoveis.service.js";
import { PessoasRepository } from "../pessoas/pessoas.repository.js";
import { PessoasService } from "../pessoas/pessoas.service.js";
import { parsearCsvImportacao } from "./csv-parser.js";
import {
  type ErroLinhaImportacao,
  ImportacoesRepository,
  type LoteImportacaoItemDto,
  type LoteImportacaoRegistro,
} from "./importacoes.repository.js";

export interface LoteImportacaoResumoDto {
  uuid: string;
  entidade: EntidadeImportacao;
  nome_arquivo: string;
  sha256: string;
  status: StatusLoteImportacao;
  separador: ";" | ",";
  colunas: string[];
  total_linhas: number;
  amostra: Array<Record<string, string>>;
  mapeamento: Record<string, string>;
  erros: ErroLinhaImportacao[];
  itens: LoteImportacaoItemDto[];
  criado_em: string;
  atualizado_em: string;
  desfeito_em: string | null;
}

export interface ResultadoValidacaoLoteDto {
  uuid: string;
  status: "validado" | "validado_com_erros";
  total_linhas: number;
  validas: number;
  erros: ErroLinhaImportacao[];
}

interface ItemAlteradoDesfazer {
  entidade: EntidadeImportacao;
  entidade_id: number;
  codigo: string | null;
  motivos: string[];
}

function resumirLote(lote: LoteImportacaoRegistro): LoteImportacaoResumoDto {
  return {
    uuid: lote.uuid,
    entidade: lote.entidade,
    nome_arquivo: lote.nome_arquivo,
    sha256: lote.sha256,
    status: lote.status,
    separador: lote.separador,
    colunas: lote.colunas,
    total_linhas: lote.linhas.length,
    amostra: lote.linhas.slice(0, 20),
    mapeamento: lote.mapeamento,
    erros: lote.erros,
    itens: lote.itens,
    criado_em: lote.criado_em,
    atualizado_em: lote.atualizado_em,
    desfeito_em: lote.desfeito_em,
  };
}

function converterBooleanoCsv(valor: string): boolean | undefined {
  const norm = valor.trim().toLowerCase();
  if (norm === "true" || norm === "sim" || norm === "1" || norm === "s") return true;
  if (norm === "false" || norm === "nao" || norm === "não" || norm === "0" || norm === "n") {
    return false;
  }
  return undefined;
}

function converterInteiroCsv(valor: string): number | undefined {
  const limpo = valor.trim();
  if (!limpo) return undefined;
  const parsed = Number.parseInt(limpo, 10);
  return Number.isFinite(parsed) && String(parsed) === limpo ? parsed : undefined;
}

function converterValorMonetarioCsv(
  valor: unknown,
): { centavos: bigint } | { vazio: true } | { erro: string } {
  if (valor === undefined || valor === null) {
    return { vazio: true };
  }
  if (typeof valor !== "string") {
    return { erro: "Valor monetário inválido" };
  }
  const limpo = valor.trim();
  if (!limpo) {
    return { vazio: true };
  }

  const semPrefixo = limpo.replace(/^R\$\s*/i, "").replace(/\s+/g, "");
  if (!semPrefixo) {
    return { erro: "Valor monetário inválido" };
  }

  // Aceita decimal com ponto de 1-2 casas (ex.: "250.50") sem confundir com milhar pt-BR ("2.500")
  const textoNormalizado = /^-?\d+\.\d{1,2}$/.test(semPrefixo)
    ? semPrefixo.replace(".", ",")
    : limpo;

  try {
    return { centavos: converterReaisParaCentavos(textoNormalizado) };
  } catch {
    return { erro: "Valor monetário inválido" };
  }
}

function formatarErrosZod(issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>) {
  const mapa: Record<string, string> = {};
  for (const issue of issues) {
    const chave = issue.path.length > 0 ? issue.path.map(String).join(".") : "registro";
    if (!mapa[chave]) {
      mapa[chave] = issue.message;
    }
  }
  return mapa;
}

@Injectable()
export class ImportacoesService {
  constructor(
    @Inject(ImportacoesRepository) private readonly repo: ImportacoesRepository,
    @Inject(PessoasService) private readonly pessoasService: PessoasService,
    @Inject(PessoasRepository) private readonly pessoasRepo: PessoasRepository,
    @Inject(ImoveisService) private readonly imoveisService: ImoveisService,
    @Inject(ImoveisRepository) private readonly imoveisRepo: ImoveisRepository,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  async criarLote(
    dados: CriarLoteImportacaoInput,
    ator: AtorAuditoria = {},
  ): Promise<LoteImportacaoResumoDto> {
    const sha256 = createHash("sha256")
      .update(`${dados.conteudo_csv}:${randomUUID()}`, "utf8")
      .digest("hex");
    const db = this.repo.exigirBanco();

    const parseado = parsearCsvImportacao(dados.conteudo_csv, dados.separador);
    if (parseado.colunas.length === 0 || parseado.linhas.length === 0) {
      throw new DominioErro(
        "VALIDACAO",
        "O arquivo CSV precisa conter cabeçalho e ao menos uma linha de dados",
      );
    }

    return db.transaction().execute(async (tx) => {
      const lote = await this.repo.criarLote(
        {
          entidade: dados.entidade,
          nome_arquivo: dados.nome_arquivo,
          sha256,
          separador: parseado.separador,
          colunas: parseado.colunas,
          linhas: parseado.linhas,
          criadoPor: ator.usuarioId ?? null,
        },
        tx,
      );

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "lote_importacao",
        entidadeId: lote.uuid,
        antes: null,
        depois: {
          uuid: lote.uuid,
          entidade: lote.entidade,
          nome_arquivo: lote.nome_arquivo,
          sha256: lote.sha256,
          total_linhas: lote.linhas.length,
        },
      });

      return resumirLote(lote);
    });
  }

  async buscarPorUuid(uuid: string): Promise<LoteImportacaoResumoDto> {
    const lote = await this.repo.buscarPorUuid(uuid);
    if (!lote) {
      throw new DominioErro("NAO_ENCONTRADO", "Lote de importação não encontrado");
    }
    return resumirLote(lote);
  }

  async salvarMapeamento(
    uuid: string,
    entrada: MapeamentoImportacaoInput,
    ator: AtorAuditoria = {},
  ): Promise<LoteImportacaoResumoDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const lote = await this.repo.buscarPorUuid(uuid, tx, { travar: true });
      if (!lote) {
        throw new DominioErro("NAO_ENCONTRADO", "Lote de importação não encontrado");
      }
      if (lote.status === "gravado" || lote.status === "desfeito") {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Lote já gravado ou desfeito não aceita alteração de mapeamento",
        );
      }

      const colunasCsv = new Set(lote.colunas);
      const camposInexistentes = Object.keys(entrada.mapeamento).filter((c) => !colunasCsv.has(c));
      if (camposInexistentes.length > 0) {
        throw new DominioErro(
          "VALIDACAO",
          "Coluna(s) informada(s) no mapeamento não existem no CSV",
          {
            campos: { mapeamento: `Colunas ausentes: ${camposInexistentes.join(", ")}` },
          },
        );
      }

      const atualizado = await this.repo.salvarMapeamento(uuid, entrada.mapeamento, tx);
      if (!atualizado) {
        throw new DominioErro("NAO_ENCONTRADO", "Lote de importação não encontrado");
      }

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "alterar",
        entidade: "lote_importacao",
        entidadeId: uuid,
        antes: { mapeamento: lote.mapeamento, status: lote.status },
        depois: { mapeamento: atualizado.mapeamento, status: atualizado.status },
      });

      return resumirLote(atualizado);
    });
  }

  async validarDryRun(uuid: string): Promise<ResultadoValidacaoLoteDto> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const lote = await this.repo.buscarPorUuid(uuid, tx, { travar: true });
      if (!lote) {
        throw new DominioErro("NAO_ENCONTRADO", "Lote de importação não encontrado");
      }
      if (lote.status === "gravado" || lote.status === "desfeito") {
        throw new DominioErro("REGRA_NEGOCIO", "Lote já finalizado não pode ser revalidado");
      }
      if (Object.keys(lote.mapeamento).length === 0) {
        throw new DominioErro(
          "REGRA_NEGOCIO",
          "Configure o mapeamento de colunas antes de validar",
        );
      }

      const { erros } = await this.validarLinhasLote(lote, tx);
      const novoStatus = erros.length > 0 ? "validado_com_erros" : "validado";

      await this.repo.salvarResultadoValidacao(uuid, novoStatus, erros, tx);

      return {
        uuid,
        status: novoStatus,
        total_linhas: lote.linhas.length,
        validas: lote.linhas.length - erros.length,
        erros,
      };
    });
  }

  async gravarLote(
    uuid: string,
    ator: AtorAuditoria = {},
  ): Promise<{
    uuid: string;
    status: "gravado";
    criados: number;
    itens: LoteImportacaoItemDto[];
  }> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const lote = await this.repo.buscarPorUuid(uuid, tx, { travar: true });
      if (!lote) {
        throw new DominioErro("NAO_ENCONTRADO", "Lote de importação não encontrado");
      }
      if (lote.status !== "validado" && lote.status !== "validado_com_erros") {
        throw new DominioErro("REGRA_NEGOCIO", "Execute a validação antes de gravar o lote");
      }

      const validacao = await this.validarLinhasLote(lote, tx);
      if (validacao.entradasValidas.length === 0) {
        throw new DominioErro("REGRA_NEGOCIO", "Nenhuma linha válida encontrada para gravar", {
          detalhes: { erros: validacao.erros },
        });
      }

      const itensCriados: LoteImportacaoItemDto[] = [];
      for (const itemValidado of validacao.entradasValidas) {
        if (itemValidado.entidade === "pessoa") {
          const criada = await this.pessoasService.criarNaTransacao(tx, itemValidado.dados, ator);
          itensCriados.push({
            entidade: "pessoa",
            entidade_id: criada.id,
            versao_gravada: criada.versao,
          });
        } else if (itemValidado.entidade === "imovel") {
          const criado = await this.imoveisService.criarNaTransacao(tx, itemValidado.dados, ator);
          itensCriados.push({
            entidade: "imovel",
            entidade_id: criado.id,
            versao_gravada: criado.versao,
          });
        } else {
          throw new DominioErro(
            "REGRA_NEGOCIO",
            "Importação definitiva de leads estará disponível após ativação do módulo comercial",
          );
        }
      }

      await this.repo.registrarItensGravados(uuid, itensCriados, tx);

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "criar",
        entidade: "lote_importacao_gravacao",
        entidadeId: uuid,
        antes: { status: lote.status },
        depois: { status: "gravado", criados: itensCriados.length },
      });

      return {
        uuid,
        status: "gravado",
        criados: itensCriados.length,
        itens: itensCriados,
      };
    });
  }

  async desfazerLote(
    uuid: string,
    ator: AtorAuditoria = {},
  ): Promise<{ uuid: string; status: "desfeito"; removidos: number }> {
    const db = this.repo.exigirBanco();
    return db.transaction().execute(async (tx) => {
      const lote = await this.repo.buscarPorUuid(uuid, tx, { travar: true });
      if (!lote) {
        throw new DominioErro("NAO_ENCONTRADO", "Lote de importação não encontrado");
      }
      if (lote.status !== "gravado") {
        throw new DominioErro("REGRA_NEGOCIO", "Apenas lotes gravados podem ser desfeitos");
      }

      const itensAlterados: ItemAlteradoDesfazer[] = [];
      for (const item of lote.itens) {
        const motivos = await this.verificarImpedimentosDesfazerItem(item, tx);
        if (motivos.length > 0) {
          const atual = await this.repo.buscarEstadoAtualItem(item.entidade, item.entidade_id, tx);
          itensAlterados.push({
            entidade: item.entidade,
            entidade_id: item.entidade_id,
            codigo: atual?.codigo ?? null,
            motivos,
          });
        }
      }

      if (itensAlterados.length > 0) {
        throw new DominioErro(
          "DEPENDENCIA",
          "Há registros importados que foram alterados ou possuem vínculos e impedem desfazer o lote",
          { detalhes: { itensAlterados } },
        );
      }

      for (const item of lote.itens) {
        await this.repo.excluirItemDefinitivamente(
          item.entidade,
          item.entidade_id,
          item.versao_gravada,
          tx,
        );
      }

      await this.repo.marcarDesfeito(uuid, tx);

      await this.auditoria.registrar(tx, {
        usuarioId: ator.usuarioId ?? null,
        ip: ator.ip ?? null,
        acao: "apagar",
        entidade: "lote_importacao",
        entidadeId: uuid,
        antes: { status: lote.status, itens: lote.itens.length },
        depois: { status: "desfeito", removidos: lote.itens.length },
      });

      return {
        uuid,
        status: "desfeito",
        removidos: lote.itens.length,
      };
    });
  }

  private async verificarImpedimentosDesfazerItem(
    item: LoteImportacaoItemDto,
    tx: Transaction<BancoDados>,
  ): Promise<string[]> {
    const atual = await this.repo.buscarEstadoAtualItem(item.entidade, item.entidade_id, tx);
    if (!atual) {
      return ["Registro já removido do banco"];
    }
    const motivos: string[] = [];
    if (atual.deletado_em !== null) {
      motivos.push("Registro enviado para a lixeira após importação");
    }
    if (atual.versao !== item.versao_gravada) {
      motivos.push("Registro editado após importação");
    }
    if (!atual.pendente) {
      motivos.push("Cadastro concluído manualmente após importação");
    }

    const deps =
      item.entidade === "pessoa"
        ? await this.pessoasRepo.listarDependencias(item.entidade_id, tx)
        : item.entidade === "imovel"
          ? await this.imoveisRepo.listarDependencias(item.entidade_id, tx)
          : [];

    for (const dep of deps) {
      motivos.push(`Possui vínculo em ${dep}`);
    }

    return motivos;
  }

  private async validarLinhasLote(
    lote: LoteImportacaoRegistro,
    tx: Transaction<BancoDados>,
  ): Promise<{
    erros: ErroLinhaImportacao[];
    entradasValidas: Array<
      | { entidade: "pessoa"; dados: CriarPessoaInput }
      | { entidade: "imovel"; dados: CriarImovelInput }
    >;
  }> {
    const erros: ErroLinhaImportacao[] = [];
    const entradasValidas: Array<
      | { entidade: "pessoa"; dados: CriarPessoaInput }
      | { entidade: "imovel"; dados: CriarImovelInput }
    > = [];
    const documentosNoLote = new Set<string>();

    for (let idx = 0; idx < lote.linhas.length; idx++) {
      const linhaNum = idx + 2;
      const linhaBruta = lote.linhas[idx] ?? {};
      const brutos = this.projetarLinhaMapeada(linhaBruta, lote.mapeamento);

      if (lote.entidade === "pessoa") {
        const res = await this.validarLinhaPessoa(brutos, documentosNoLote, tx);
        if ("erros" in res) {
          erros.push({ linha: linhaNum, erros: res.erros });
        } else {
          entradasValidas.push({ entidade: "pessoa", dados: res.dados });
        }
      } else if (lote.entidade === "imovel") {
        const res = await this.validarLinhaImovel(brutos, tx);
        if ("erros" in res) {
          erros.push({ linha: linhaNum, erros: res.erros });
        } else {
          entradasValidas.push({ entidade: "imovel", dados: res.dados });
        }
      } else {
        const tabelaLeadsOk = await this.repo.tabelaExiste("leads", tx);
        erros.push({
          linha: linhaNum,
          erros: {
            entidade: tabelaLeadsOk
              ? "Importação de leads requer mapeamento comercial específico"
              : "Módulo comercial (leads) ainda não habilitado nesta etapa",
          },
        });
      }
    }

    return { erros, entradasValidas };
  }

  private projetarLinhaMapeada(
    linhaCsv: Record<string, string>,
    mapeamento: Record<string, string>,
  ): Record<string, unknown> {
    const saida: Record<string, unknown> = {};
    const endereco: Record<string, string> = {};
    const campos: Record<string, string> = {};

    for (const [colCsv, destino] of Object.entries(mapeamento)) {
      const valorBruto = linhaCsv[colCsv];
      if (valorBruto === undefined || valorBruto.trim() === "") {
        continue;
      }
      const valor = valorBruto.trim();
      if (destino.startsWith("endereco.")) {
        endereco[destino.slice("endereco.".length)] = valor;
      } else if (destino.startsWith("campos.")) {
        campos[destino.slice("campos.".length)] = valor;
      } else {
        saida[destino] = valor;
      }
    }

    if (Object.keys(endereco).length > 0) {
      saida.endereco = endereco;
    }
    if (Object.keys(campos).length > 0) {
      saida.campos = campos;
    }

    return saida;
  }

  private async validarLinhaPessoa(
    bruto: Record<string, unknown>,
    documentosNoLote: Set<string>,
    tx: Transaction<BancoDados>,
  ): Promise<{ dados: CriarPessoaInput } | { erros: Record<string, string> }> {
    const entrada: Record<string, unknown> = {
      ...bruto,
      pendente: true,
    };

    if (typeof bruto.papeis === "string") {
      entrada.papeis = bruto.papeis
        .split(/[|,]/)
        .map((s) => s.trim())
        .filter(Boolean);
    }

    const parsed = CriarPessoaSchema.safeParse(entrada);
    if (!parsed.success) {
      return { erros: formatarErrosZod(parsed.error.issues) };
    }

    if (parsed.data.cpf_cnpj) {
      const dig = somenteDigitos(parsed.data.cpf_cnpj);
      if (documentosNoLote.has(dig)) {
        return { erros: { cpf_cnpj: "CPF ou CNPJ repetido no mesmo arquivo CSV" } };
      }
      const existenteId = await this.pessoasRepo.buscarPorCpfCnpj(parsed.data.cpf_cnpj, tx);
      if (existenteId !== null) {
        return { erros: { cpf_cnpj: "CPF ou CNPJ já cadastrado no sistema" } };
      }
      documentosNoLote.add(dig);
    }

    return { dados: parsed.data };
  }

  private async validarLinhaImovel(
    bruto: Record<string, unknown>,
    tx: Transaction<BancoDados>,
  ): Promise<{ dados: CriarImovelInput } | { erros: Record<string, string> }> {
    const normalizarTextoEnum = (valor: unknown): unknown => {
      if (typeof valor !== "string") return valor;
      return valor
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
    };

    const entrada: Record<string, unknown> = {
      ...bruto,
      pendente: true,
    };

    // apelidos usados no CSV do sistema antigo
    const apelidosTipo: Record<string, string> = { ponto: "loja", area: "terreno" };
    const tiposValidos = new Set<string>(TIPOS_IMOVEL);

    if (entrada.tipo_imovel !== undefined) {
      const tipoNorm = normalizarTextoEnum(entrada.tipo_imovel);
      if (typeof tipoNorm === "string") {
        const chave = tipoNorm.replace(/\s+/g, "_");
        // tipo desconhecido segue cru para o schema apontar o erro na linha
        entrada.tipo_imovel = tiposValidos.has(chave) ? chave : (apelidosTipo[chave] ?? tipoNorm);
      }
    }
    if (
      !entrada.logradouro ||
      (typeof entrada.logradouro === "string" && entrada.logradouro.trim().length < 2)
    ) {
      entrada.logradouro = "Não informado";
    }
    if (entrada.finalidade !== undefined) {
      entrada.finalidade = normalizarTextoEnum(entrada.finalidade);
    }
    if (entrada.pretensao !== undefined) {
      entrada.pretensao = normalizarTextoEnum(entrada.pretensao);
    }

    const errosMonetarios: Record<string, string> = {};
    if (entrada.campos && typeof entrada.campos === "object" && !Array.isArray(entrada.campos)) {
      const camposLimpos: Record<string, unknown> = {
        ...(entrada.campos as Record<string, unknown>),
      };
      for (const chave of ["valor_venda", "valor_locacao", "valor_condominio", "valor_iptu"]) {
        if (chave in camposLimpos) {
          const convertido = converterValorMonetarioCsv(camposLimpos[chave]);
          if ("erro" in convertido) {
            errosMonetarios[chave] = convertido.erro;
            delete camposLimpos[chave];
          } else if ("vazio" in convertido || convertido.centavos === 0n) {
            delete camposLimpos[chave];
          } else if (convertido.centavos < 0n) {
            errosMonetarios[chave] = "Valor monetário não pode ser negativo";
            delete camposLimpos[chave];
          } else {
            // campo tipo "dinheiro" é string de centavos
            camposLimpos[chave] = convertido.centavos.toString();
          }
        }
      }
      entrada.campos = camposLimpos;
    }

    if (!entrada.pretensao) {
      const camposObj =
        entrada.campos && typeof entrada.campos === "object" && !Array.isArray(entrada.campos)
          ? (entrada.campos as Record<string, unknown>)
          : {};
      const temVenda = "valor_venda" in camposObj;
      const temLocacao = "valor_locacao" in camposObj;
      entrada.pretensao = temVenda && temLocacao ? "ambos" : temLocacao ? "locacao" : "venda";
    }

    if (!entrada.numero || (typeof entrada.numero === "string" && !entrada.numero.trim())) {
      entrada.numero = "S/N";
    }
    if (!entrada.estado || (typeof entrada.estado === "string" && !entrada.estado.trim())) {
      entrada.estado = "RJ";
    }
    if (!entrada.cep || (typeof entrada.cep === "string" && !entrada.cep.trim())) {
      entrada.cep = "00000000";
    }
    if (
      !entrada.local_chaves ||
      (typeof entrada.local_chaves === "string" && !entrada.local_chaves.trim())
    ) {
      entrada.local_chaves = "Não informado";
    }

    if (typeof bruto.proprietario_id === "string") {
      const propId = converterInteiroCsv(bruto.proprietario_id);
      if (propId !== undefined) {
        entrada.proprietarios = [{ pessoa_id: propId, cota_pb: 10000 }];
      }
      delete entrada.proprietario_id;
    }

    if (typeof bruto.edificio_id === "string") {
      entrada.edificio_id = converterInteiroCsv(bruto.edificio_id) ?? null;
    }

    if (typeof bruto.locado === "string") {
      const b = converterBooleanoCsv(bruto.locado);
      if (b !== undefined) {
        entrada.locado = b;
      }
    }

    const parsed = CriarImovelSchema.safeParse(entrada);
    if (!parsed.success || Object.keys(errosMonetarios).length > 0) {
      return {
        erros: {
          ...(parsed.success ? {} : formatarErrosZod(parsed.error.issues)),
          ...errosMonetarios,
        },
      };
    }

    if (parsed.data.edificio_id !== undefined && parsed.data.edificio_id !== null) {
      const existeEd = await this.imoveisRepo.edificioExiste(parsed.data.edificio_id, tx);
      if (!existeEd) {
        return { erros: { edificio_id: "Edifício não encontrado" } };
      }
    }

    for (const p of parsed.data.proprietarios) {
      if ("pessoa_id" in p) {
        const valido = await this.imoveisRepo.verificarProprietarioValido(p.pessoa_id, tx);
        if (!valido) {
          return {
            erros: { proprietarios: `Pessoa #${p.pessoa_id} inválida ou sem papel proprietário` },
          };
        }
      }
    }

    return { dados: parsed.data };
  }
}
