import type { ModuleManifest } from "../nucleo/modulos.registry.js";

export const MANIFESTO_OPERACOES: ModuleManifest = {
  nome: "operacoes",
  dependeDe: ["nucleo", "cadastros", "contratos", "financeiro"],
  permissoes: [
    {
      acao: "ler",
      padrao: { gestor: true, financeiro: true, administrativo: true, comercial: true },
    },
    {
      acao: "escrever",
      padrao: { gestor: true, financeiro: false, administrativo: true, comercial: false },
    },
    {
      acao: "gerenciar",
      padrao: { gestor: true, financeiro: false, administrativo: true, comercial: false },
    },
  ],
  rotas: [
    { metodo: "GET", caminho: "/api/v1/manutencoes", modulo: "operacoes", acao: "ler" },
    { metodo: "POST", caminho: "/api/v1/manutencoes", modulo: "operacoes", acao: "escrever" },
    { metodo: "GET", caminho: "/api/v1/manutencoes/:id", modulo: "operacoes", acao: "ler" },
    { metodo: "PATCH", caminho: "/api/v1/manutencoes/:id", modulo: "operacoes", acao: "escrever" },
    {
      metodo: "DELETE",
      caminho: "/api/v1/manutencoes/:id",
      modulo: "operacoes",
      acao: "gerenciar",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/manutencoes/:id/orcamentos",
      modulo: "operacoes",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/manutencoes/:id/aprovacao",
      modulo: "operacoes",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/manutencoes/:id/iniciar",
      modulo: "operacoes",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/manutencoes/:id/concluir",
      modulo: "operacoes",
      acao: "escrever",
    },
    { metodo: "GET", caminho: "/api/v1/vistorias", modulo: "operacoes", acao: "ler" },
    { metodo: "GET", caminho: "/api/v1/vistorias/comparar", modulo: "operacoes", acao: "ler" },
    { metodo: "POST", caminho: "/api/v1/vistorias", modulo: "operacoes", acao: "escrever" },
    { metodo: "GET", caminho: "/api/v1/vistorias/:id", modulo: "operacoes", acao: "ler" },
    { metodo: "PATCH", caminho: "/api/v1/vistorias/:id", modulo: "operacoes", acao: "escrever" },
    {
      metodo: "DELETE",
      caminho: "/api/v1/vistorias/:id",
      modulo: "operacoes",
      acao: "gerenciar",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/vistorias/:id/itens",
      modulo: "operacoes",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/vistorias/:id/emitir",
      modulo: "operacoes",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/vistorias/:id/contestacoes",
      modulo: "operacoes",
      acao: "escrever",
    },
    { metodo: "GET", caminho: "/api/v1/seguros", modulo: "operacoes", acao: "ler" },
    { metodo: "GET", caminho: "/api/v1/seguros/a-vencer", modulo: "operacoes", acao: "ler" },
    { metodo: "POST", caminho: "/api/v1/seguros", modulo: "operacoes", acao: "escrever" },
    { metodo: "GET", caminho: "/api/v1/seguros/:id", modulo: "operacoes", acao: "ler" },
    { metodo: "PATCH", caminho: "/api/v1/seguros/:id", modulo: "operacoes", acao: "escrever" },
    {
      metodo: "DELETE",
      caminho: "/api/v1/seguros/:id",
      modulo: "operacoes",
      acao: "gerenciar",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/seguros/:id/sinistros",
      modulo: "operacoes",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/seguros/:id/renovar",
      modulo: "operacoes",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/seguros/:id/cancelar",
      modulo: "operacoes",
      acao: "escrever",
    },
  ],
};
