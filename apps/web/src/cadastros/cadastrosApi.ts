import type {
  AtualizarEdificioInput,
  AtualizarImovelInput,
  AtualizarPessoaInput,
  CriarAvaliacaoPrestadorInput,
  CriarEdificioInput,
  CriarImovelInput,
  CriarLoteImportacaoInput,
  CriarPessoaInput,
  EntidadeImportacao,
  FinalidadeImovel,
  FormatoExportacao,
  ListagemExportacao,
  PapelPessoa,
  PretensaoImovel,
  StatusLoteImportacao,
  TipoImovel,
  TipoPessoa,
} from "@pinciara/shared";
import { baixarArquivoApi, requisitarApi } from "../api/cliente.js";

export interface ImovelProprietarioDto {
  pessoa_id: number;
  codigo: string;
  nome: string;
  cota_pb: number;
  ativo: boolean;
}

export interface ImovelDetalhesDto {
  metragem_m2: string | null;
  salas: number | null;
  quartos: number | null;
  banheiros: number | null;
  lavabos: number | null;
  vagas_cobertas?: number;
  vagas_descobertas?: number;
  infraestrutura: Record<string, boolean>;
  servicos: Record<string, boolean>;
  lazer: Record<string, boolean>;
  social: Record<string, boolean>;
  intima: Record<string, boolean>;
  caracteristicas?: Record<string, string>;
}

export interface ImovelDto {
  id: number;
  codigo: string;
  tipo_imovel: TipoImovel;
  edificio_id: number | null;
  logradouro: string;
  numero: string;
  complemento: string | null;
  bairro: string | null;
  cidade: string;
  estado: string;
  cep: string;
  pretensao: PretensaoImovel;
  finalidade: FinalidadeImovel;
  locado: boolean;
  local_chaves: string;
  iptu_inscricao: string | null;
  funesbom_inscricao: string | null;
  observacoes: string | null;
  descricao: string | null;
  condicoes_comerciais: string | null;
  pendente: boolean;
  ativo: boolean;
  inativado_em: string | null;
  campos: Record<string, unknown>;
  versao: number;
  criado_em: string;
  atualizado_em: string;
  deletado_em: string | null;
  detalhes: ImovelDetalhesDto;
  tipos_piso_ids: number[];
  codigos_anteriores: string[];
  proprietarios: ImovelProprietarioDto[];
}

export interface PessoaDto {
  id: number;
  codigo: string;
  tipo_pessoa: TipoPessoa;
  nome: string;
  cpf_cnpj: string | null;
  telefone: string | null;
  email: string | null;
  emails_extras: string[];
  nascimento: string | null;
  rg: string | null;
  profissao: string | null;
  endereco: Record<string, unknown> | null;
  observacoes: string | null;
  papel_principal: PapelPessoa;
  papeis: PapelPessoa[];
  pendente: boolean;
  campos: Record<string, unknown>;
  versao: number;
  criado_em: string;
  atualizado_em: string;
  deletado_em: string | null;
  dados_proprietario?: {
    pix_chave: string | null;
    banco: string | null;
    agencia: string | null;
    conta: string | null;
    dia_repasse: number | null;
  };
  dados_inquilino?: {
    imovel_referencia_id: number;
    portal_origem_id: number;
    renda_centavos: string | null;
    garantia_observacao: string | null;
  };
  dados_corretor?: { creci: string | null; usuario_id: number | null };
  dados_fornecedor?: { ramo: string | null };
  dados_fiador?: { renda_centavos: string | null; patrimonio_centavos: string | null };
  dados_prestador?: { servico_prestado: string | null; observacoes_internas: string | null };
}

export interface AvaliacaoPrestadorDto {
  id: number;
  pessoa_id: number;
  nota: number;
  comentario: string | null;
  autor_id: number | null;
  criado_em: string;
}

export interface EdificioDto {
  id: number;
  codigo: string;
  nome: string;
  endereco: string;
  administradora: string | null;
  observacoes: string | null;
  versao: number;
  criado_em: string;
  atualizado_em: string;
  deletado_em: string | null;
}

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

export interface ErroLinhaImportacaoDto {
  linha: number;
  erros: Record<string, string>;
}

export interface LoteImportacaoDto {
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
  erros: ErroLinhaImportacaoDto[];
  itens: Array<{ entidade: EntidadeImportacao; entidade_id: number; codigo?: string | null }>;
  criado_em: string;
  atualizado_em: string;
  desfeito_em: string | null;
}

export interface ResultadoValidacaoLoteDto {
  uuid: string;
  status: "validado" | "validado_com_erros";
  total_linhas: number;
  validas: number;
  erros: ErroLinhaImportacaoDto[];
}

export function textoPercentualParaPb(texto: string): number | null {
  const limpo = texto.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(limpo)) {
    return null;
  }
  const [parteInt = "0", parteFrac = ""] = limpo.split(".");
  const inteira = Number.parseInt(parteInt, 10);
  const frac = Number.parseInt(parteFrac.padEnd(2, "0"), 10);
  return inteira * 100 + frac;
}

export function pbParaTextoPercentual(pb: number): string {
  const inteira = Math.floor(pb / 100);
  const frac = pb % 100;
  return frac === 0 ? String(inteira) : `${inteira},${String(frac).padStart(2, "0")}`;
}

export async function listarImoveisApi(filtros: {
  q?: string | undefined;
  tipo?: TipoImovel | undefined;
  pretensao?: PretensaoImovel | undefined;
  locado?: boolean | undefined;
  pendente?: boolean | undefined;
  pagina?: number | undefined;
  limite?: number | undefined;
}): Promise<{
  dados: ImovelDto[];
  total: number;
  resumo?: { total: number; locados: number; disponiveis: number; pendentes: number };
}> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(filtros)) {
    if (v !== undefined && v !== "") {
      qs.set(k, String(v));
    }
  }
  const suf = qs.toString() ? `?${qs.toString()}` : "";
  return requisitarApi(`/imoveis${suf}`);
}

export async function buscarImovelApi(id: number, incluirZeros = false): Promise<ImovelDto> {
  const suf = incluirZeros ? "?incluirZeros=true" : "";
  return requisitarApi(`/imoveis/${id}${suf}`);
}

export async function criarImovelApi(corpo: CriarImovelInput): Promise<ImovelDto> {
  return requisitarApi("/imoveis", { metodo: "POST", corpo });
}

export async function atualizarImovelApi(
  id: number,
  corpo: AtualizarImovelInput,
): Promise<ImovelDto> {
  return requisitarApi(`/imoveis/${id}`, { metodo: "PATCH", corpo });
}

export async function definirProprietariosImovelApi(
  id: number,
  proprietarios: Array<{ pessoa_id: number; cota_pb: number }>,
): Promise<ImovelDto> {
  return requisitarApi(`/imoveis/${id}/proprietarios`, {
    metodo: "PUT",
    corpo: { proprietarios },
  });
}

export async function apagarImovelApi(id: number): Promise<void> {
  await requisitarApi(`/imoveis/${id}`, { metodo: "DELETE" });
}

export async function concluirImovelApi(id: number, versao: number): Promise<ImovelDto> {
  return requisitarApi(`/imoveis/${id}/concluir`, { metodo: "POST", corpo: { versao } });
}

export async function listarHistoricoCodigoImovelApi(
  id: number,
): Promise<Array<{ codigo: string; substituido_em: string }>> {
  const r = await requisitarApi<{ dados: Array<{ codigo: string; substituido_em: string }> }>(
    `/imoveis/${id}/historico-codigo`,
  );
  return r.dados ?? [];
}

export async function listarPlacasImovelApi(
  id: number,
): Promise<Array<{ id: number; codigo: string; status: string }>> {
  const r = await requisitarApi<{ dados: Array<{ id: number; codigo: string; status: string }> }>(
    `/imoveis/${id}/placas`,
  );
  return r.dados ?? [];
}

export async function listarRelacionadosImovelApi(
  caminho: string,
): Promise<Array<Record<string, unknown>>> {
  const r = await requisitarApi<{ dados?: Array<Record<string, unknown>> }>(caminho);
  return r.dados ?? [];
}

export async function listarAnexosEntidadeApi(
  entidadeTipo: string,
  entidadeId: number,
): Promise<AnexoResumo[]> {
  const r = await requisitarApi<{ dados: AnexoResumo[] }>(
    `/anexos?entidade_tipo=${encodeURIComponent(entidadeTipo)}&entidade_id=${entidadeId}`,
  );
  return r.dados ?? [];
}

export interface AnexoResumo {
  id: number;
  nome_original: string;
  categoria: string;
  status: string;
}

/** Sessão na API, depois bytes direto para o Google Drive (sem passar pelo limite da Vercel), depois confirmação. */
export async function enviarAnexoApi(
  entidadeTipo: string,
  entidadeId: number,
  arquivo: File,
): Promise<AnexoResumo> {
  const { anexo, uploadUrl } = await requisitarApi<{ anexo: AnexoResumo; uploadUrl: string }>(
    "/anexos/sessoes",
    {
      metodo: "POST",
      corpo: {
        entidade_tipo: entidadeTipo,
        entidade_id: entidadeId,
        categoria: arquivo.type.startsWith("image/") ? "foto" : "documento",
        nome_original: arquivo.name,
        mime_declarado: arquivo.type || "application/octet-stream",
        tamanho_bytes: arquivo.size,
      },
    },
  );
  const envio = await fetch(uploadUrl, { method: "PUT", body: arquivo });
  if (!envio.ok) {
    throw new Error(`Falha ao enviar ${arquivo.name} para o Google Drive`);
  }
  return requisitarApi(`/anexos/${anexo.id}/confirmar`, { metodo: "POST" });
}

export async function baixarAnexoApi(anexo: AnexoResumo): Promise<void> {
  await baixarArquivoApi(`/anexos/${anexo.id}/download`, anexo.nome_original);
}

export async function listarPessoasApi(filtros: {
  q?: string | undefined;
  tipo_pessoa?: TipoPessoa | undefined;
  papel?: PapelPessoa | undefined;
  pendente?: boolean | undefined;
  pagina?: number | undefined;
  limite?: number | undefined;
}): Promise<{ dados: PessoaDto[]; total: number }> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(filtros)) {
    if (v !== undefined && v !== "") {
      qs.set(k, String(v));
    }
  }
  const suf = qs.toString() ? `?${qs.toString()}` : "";
  return requisitarApi(`/pessoas${suf}`);
}

export async function buscarPessoaApi(id: number): Promise<PessoaDto> {
  return requisitarApi(`/pessoas/${id}`);
}

export async function criarPessoaApi(corpo: CriarPessoaInput): Promise<PessoaDto> {
  return requisitarApi("/pessoas", { metodo: "POST", corpo });
}

export async function atualizarPessoaApi(
  id: number,
  corpo: AtualizarPessoaInput,
): Promise<PessoaDto> {
  return requisitarApi(`/pessoas/${id}`, { metodo: "PATCH", corpo });
}

export async function apagarPessoaApi(id: number): Promise<void> {
  await requisitarApi(`/pessoas/${id}`, { metodo: "DELETE" });
}

export async function adicionarPapelPessoaApi(
  id: number,
  corpo: { papel: PapelPessoa; [k: string]: unknown },
): Promise<PessoaDto> {
  return requisitarApi(`/pessoas/${id}/papeis`, { metodo: "POST", corpo });
}

export async function removerPapelPessoaApi(id: number, papel: PapelPessoa): Promise<PessoaDto> {
  return requisitarApi(`/pessoas/${id}/papeis/${papel}`, { metodo: "DELETE" });
}

export async function avaliarPrestadorApi(
  id: number,
  corpo: CriarAvaliacaoPrestadorInput,
): Promise<AvaliacaoPrestadorDto> {
  return requisitarApi(`/pessoas/${id}/avaliacoes`, { metodo: "POST", corpo });
}

export async function listarLinhaTempoPessoaApi(
  id: number,
): Promise<Array<{ tipo: string; titulo: string; data: string; referencia_id?: number }>> {
  const r = await requisitarApi<{
    dados: Array<{ tipo: string; titulo: string; data: string; referencia_id?: number }>;
  }>(`/pessoas/${id}/linha-do-tempo`);
  return r.dados ?? [];
}

export async function concluirPessoaApi(id: number, versao: number): Promise<PessoaDto> {
  return requisitarApi(`/pessoas/${id}/concluir`, { metodo: "POST", corpo: { versao } });
}

export async function listarEdificiosApi(q?: string): Promise<EdificioDto[]> {
  const suf = q ? `?q=${encodeURIComponent(q)}` : "";
  const r = await requisitarApi<{ dados: EdificioDto[] }>(`/edificios${suf}`);
  return r.dados ?? [];
}

export async function criarEdificioApi(corpo: CriarEdificioInput): Promise<EdificioDto> {
  return requisitarApi("/edificios", { metodo: "POST", corpo });
}

export async function atualizarEdificioApi(
  id: number,
  corpo: AtualizarEdificioInput,
): Promise<EdificioDto> {
  return requisitarApi(`/edificios/${id}`, { metodo: "PATCH", corpo });
}

export async function apagarEdificioApi(id: number): Promise<void> {
  await requisitarApi(`/edificios/${id}`, { metodo: "DELETE" });
}

export async function listarCadastrosPendentesApi(): Promise<ItemFilaPendenteDto[]> {
  const r = await requisitarApi<{ dados: ItemFilaPendenteDto[] }>("/cadastros/pendentes");
  return r.dados ?? [];
}

export async function criarLoteImportacaoApi(
  corpo: CriarLoteImportacaoInput,
): Promise<LoteImportacaoDto> {
  return requisitarApi("/importacoes", { metodo: "POST", corpo });
}

export async function salvarMapeamentoImportacaoApi(
  uuid: string,
  mapeamento: Record<string, string>,
): Promise<LoteImportacaoDto> {
  return requisitarApi(`/importacoes/${uuid}/mapeamento`, {
    metodo: "PUT",
    corpo: { mapeamento },
  });
}

export async function validarLoteImportacaoApi(uuid: string): Promise<ResultadoValidacaoLoteDto> {
  return requisitarApi(`/importacoes/${uuid}/validar`, { metodo: "POST" });
}

export async function gravarLoteImportacaoApi(uuid: string): Promise<{
  uuid: string;
  status: string;
  total_linhas: number;
  criados: number;
  itens: Array<{ entidade: EntidadeImportacao; entidade_id: number; codigo?: string | null }>;
}> {
  return requisitarApi(`/importacoes/${uuid}/gravar`, { metodo: "POST" });
}

export async function desfazerLoteImportacaoApi(
  uuid: string,
): Promise<{ uuid: string; status: StatusLoteImportacao; removidos: number }> {
  return requisitarApi(`/importacoes/${uuid}/desfazer`, { metodo: "POST" });
}

export async function exportarListagemArquivo(
  listagem: ListagemExportacao,
  formato: FormatoExportacao,
  q?: string,
  pendente?: boolean,
): Promise<void> {
  const qs = new URLSearchParams({ formato });
  if (q?.trim()) {
    qs.set("q", q.trim());
  }
  if (pendente !== undefined) {
    qs.set("pendente", String(pendente));
  }
  await baixarArquivoApi(`/exportacoes/${listagem}?${qs.toString()}`, `${listagem}.${formato}`);
}
