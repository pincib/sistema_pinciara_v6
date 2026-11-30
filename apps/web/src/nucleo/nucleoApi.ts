import type {
  AcaoPermissaoSistema,
  AtualizarCampoPersonalizadoInput,
  AtualizarItemListaInput,
  AtualizarMatrizPermissoesInput,
  AtualizarUsuarioInput,
  CriarCampoPersonalizadoInput,
  CriarItemListaInput,
  CriarUsuarioInput,
  DefinicaoCampoPersonalizado,
  FiltroAuditoriaInput,
  ItemAtualizacaoConfigCadastroInput,
  ItemLixeiraDto,
  NomeListaSistema,
  PerfilUsuario,
  TipoRegistroCampo,
  TipoRegistroConfigCadastro,
} from "@pinciara/shared";
import { definirTokenCsrf, type RespostaSessao, requisitarApi } from "../api/cliente.js";

export type { ItemLixeiraDto };

export interface CampoPersonalizadoDto extends DefinicaoCampoPersonalizado {
  criado_em: string;
  atualizado_em: string;
}

export interface ItemListaSistemaDto {
  id: number;
  lista: NomeListaSistema;
  codigo: string | null;
  nome: string;
  ativo: boolean;
  ordem: number;
  criado_em: string;
  atualizado_em: string;
}

export interface ConfiguracaoCadastroDto {
  tipo_registro: TipoRegistroConfigCadastro;
  campo: string;
  rotulo: string;
  ativo: boolean;
  obrigatorio: boolean;
  travado_prd: boolean;
  atualizado_em: string;
}

export interface UsuarioAdminDto {
  id: number;
  nome: string;
  email: string;
  telefone: string | null;
  perfil: PerfilUsuario;
  ativo: boolean;
  trocar_senha: boolean;
}

export interface ItemMatrizPermissaoDto {
  perfil: PerfilUsuario;
  modulo: string;
  acao: AcaoPermissaoSistema;
  permitido: boolean;
}

export interface MatrizPermissoesDto {
  perfis: readonly PerfilUsuario[];
  acoes: readonly AcaoPermissaoSistema[];
  itens: ItemMatrizPermissaoDto[];
}

export interface EstadoModuloDto {
  nome: string;
  ativo: boolean;
  dependeDe: string[];
  ativadoEm: string | null;
  desativadoEm: string | null;
}

export interface RegistroAuditoriaDto {
  id: string;
  criado_em: string;
  usuario_id: number | null;
  ip: string | null;
  acao: string;
  entidade: string;
  entidade_id: string | null;
  antes: unknown;
  depois: unknown;
  hash_anterior: string;
  hash: string;
}

export async function fazerLoginApi(email: string, senha: string): Promise<RespostaSessao> {
  const resposta = await requisitarApi<RespostaSessao>("/auth/login", {
    metodo: "POST",
    corpo: { email, senha },
  });
  definirTokenCsrf(resposta.csrf);
  return resposta;
}

export async function trocarSenhaApi(senhaAtual: string, senhaNova: string): Promise<void> {
  const resposta = await requisitarApi<{ ok: boolean; csrf?: string }>("/auth/trocar-senha", {
    metodo: "POST",
    corpo: { senhaAtual, senhaNova },
  });
  if (resposta.csrf) {
    definirTokenCsrf(resposta.csrf);
  }
}

export async function listarUsuariosApi(): Promise<UsuarioAdminDto[]> {
  const r = await requisitarApi<{ dados: UsuarioAdminDto[] }>("/usuarios");
  return r.dados;
}

export async function criarUsuarioApi(
  corpo: CriarUsuarioInput,
): Promise<{ usuario: UsuarioAdminDto; senhaTemporaria: string }> {
  return requisitarApi("/usuarios", { metodo: "POST", corpo });
}

export async function atualizarUsuarioApi(
  id: number,
  corpo: AtualizarUsuarioInput,
): Promise<UsuarioAdminDto> {
  return requisitarApi(`/usuarios/${id}`, { metodo: "PATCH", corpo });
}

export async function alternarStatusUsuarioApi(
  id: number,
  ativo: boolean,
): Promise<UsuarioAdminDto> {
  const acao = ativo ? "ativar" : "desativar";
  return requisitarApi(`/usuarios/${id}/${acao}`, { metodo: "POST" });
}

export async function gerarSenhaTemporariaApi(id: number): Promise<{ senhaTemporaria: string }> {
  return requisitarApi(`/usuarios/${id}/senha-temporaria`, { metodo: "POST" });
}

export async function obterMatrizPermissoesApi(): Promise<MatrizPermissoesDto> {
  return requisitarApi("/perfis/matriz");
}

export async function salvarMatrizPermissoesApi(
  itens: AtualizarMatrizPermissoesInput["itens"],
): Promise<void> {
  await requisitarApi("/perfis/matriz", { metodo: "PUT", corpo: { itens } });
}

export async function listarModulosApi(): Promise<EstadoModuloDto[]> {
  const r = await requisitarApi<{ dados: EstadoModuloDto[] }>("/modulos");
  return r.dados;
}

export async function alternarModuloApi(nome: string, ativar: boolean): Promise<void> {
  await requisitarApi(`/modulos/${encodeURIComponent(nome)}/${ativar ? "ativar" : "desativar"}`, {
    metodo: "POST",
  });
}

export async function listarAuditoriaApi(filtros: Partial<FiltroAuditoriaInput>): Promise<{
  dados: RegistroAuditoriaDto[];
  pagina: number;
  limite: number;
  total: number;
}> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(filtros)) {
    if (v !== undefined && v !== "") {
      qs.set(k, String(v));
    }
  }
  const sufixo = qs.toString() ? `?${qs.toString()}` : "";
  return requisitarApi(`/auditoria${sufixo}`);
}

export async function listarCamposPersonalizadosApi(
  tipoRegistro?: TipoRegistroCampo,
): Promise<CampoPersonalizadoDto[]> {
  const sufixo = tipoRegistro ? `?tipo=${encodeURIComponent(tipoRegistro)}` : "";
  const r = await requisitarApi<{ dados: CampoPersonalizadoDto[] }>(
    `/campos-personalizados${sufixo}`,
  );
  return r.dados;
}

export async function criarCampoPersonalizadoApi(
  corpo: CriarCampoPersonalizadoInput,
): Promise<CampoPersonalizadoDto> {
  return requisitarApi("/campos-personalizados", { metodo: "POST", corpo });
}

export async function atualizarCampoPersonalizadoApi(
  id: number,
  corpo: AtualizarCampoPersonalizadoInput,
): Promise<CampoPersonalizadoDto> {
  return requisitarApi(`/campos-personalizados/${id}`, { metodo: "PATCH", corpo });
}

export async function listarItensSistemaApi(
  lista: NomeListaSistema,
): Promise<ItemListaSistemaDto[]> {
  const r = await requisitarApi<{ dados: ItemListaSistemaDto[] }>(`/listas/${lista}`);
  return r.dados;
}

export async function criarItemSistemaApi(
  lista: NomeListaSistema,
  corpo: CriarItemListaInput,
): Promise<ItemListaSistemaDto> {
  return requisitarApi(`/listas/${lista}`, { metodo: "POST", corpo });
}

export async function atualizarItemSistemaApi(
  lista: NomeListaSistema,
  id: number,
  corpo: AtualizarItemListaInput,
): Promise<ItemListaSistemaDto> {
  return requisitarApi(`/listas/${lista}/${id}`, { metodo: "PATCH", corpo });
}

export async function listarConfiguracoesCadastrosApi(
  tipo?: TipoRegistroConfigCadastro,
): Promise<ConfiguracaoCadastroDto[]> {
  const sufixo = tipo ? `?tipo=${encodeURIComponent(tipo)}` : "";
  const r = await requisitarApi<{ dados: ConfiguracaoCadastroDto[] }>(
    `/configuracoes/cadastros${sufixo}`,
  );
  return r.dados;
}

export async function salvarConfiguracoesCadastrosApi(
  itens: ItemAtualizacaoConfigCadastroInput[],
): Promise<void> {
  await requisitarApi("/configuracoes/cadastros", { metodo: "PUT", corpo: { itens } });
}

export async function listarLixeiraApi(entidade?: string): Promise<ItemLixeiraDto[]> {
  const sufixo = entidade ? `?entidade=${encodeURIComponent(entidade)}` : "";
  const r = await requisitarApi<{ dados: ItemLixeiraDto[] }>(`/lixeira${sufixo}`);
  return r.dados;
}

export async function restaurarLixeiraApi(entidade: string, id: string): Promise<void> {
  await requisitarApi(
    `/lixeira/${encodeURIComponent(entidade)}/${encodeURIComponent(id)}/restaurar`,
    {
      metodo: "POST",
    },
  );
}

export async function apagarDefinitivoLixeiraApi(entidade: string, id: string): Promise<void> {
  await requisitarApi(`/lixeira/${encodeURIComponent(entidade)}/${encodeURIComponent(id)}`, {
    metodo: "DELETE",
  });
}

export async function esvaziarLixeiraApi(
  confirmarContagem: number,
): Promise<{ removidos: number }> {
  return requisitarApi("/lixeira/esvaziar", {
    metodo: "POST",
    corpo: { confirmarContagem },
  });
}
