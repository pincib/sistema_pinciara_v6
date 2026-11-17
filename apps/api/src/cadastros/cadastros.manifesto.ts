import type { ModuleManifest } from "../nucleo/modulos.registry.js";

export const MANIFESTO_CADASTROS: ModuleManifest = {
  nome: "cadastros",
  dependeDe: ["nucleo"],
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
    { metodo: "GET", caminho: "/api/v1/pessoas", modulo: "cadastros", acao: "ler" },
    { metodo: "POST", caminho: "/api/v1/pessoas", modulo: "cadastros", acao: "escrever" },
    { metodo: "GET", caminho: "/api/v1/pessoas/:id", modulo: "cadastros", acao: "ler" },
    { metodo: "PATCH", caminho: "/api/v1/pessoas/:id", modulo: "cadastros", acao: "escrever" },
    { metodo: "DELETE", caminho: "/api/v1/pessoas/:id", modulo: "cadastros", acao: "gerenciar" },
    {
      metodo: "POST",
      caminho: "/api/v1/pessoas/:id/papeis",
      modulo: "cadastros",
      acao: "escrever",
    },
    {
      metodo: "DELETE",
      caminho: "/api/v1/pessoas/:id/papeis/:papel",
      modulo: "cadastros",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/pessoas/:id/avaliacoes",
      modulo: "cadastros",
      acao: "escrever",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/pessoas/:id/linha-do-tempo",
      modulo: "cadastros",
      acao: "ler",
    },
    { metodo: "GET", caminho: "/api/v1/edificios", modulo: "cadastros", acao: "ler" },
    { metodo: "POST", caminho: "/api/v1/edificios", modulo: "cadastros", acao: "escrever" },
    { metodo: "GET", caminho: "/api/v1/edificios/:id", modulo: "cadastros", acao: "ler" },
    { metodo: "PATCH", caminho: "/api/v1/edificios/:id", modulo: "cadastros", acao: "escrever" },
    { metodo: "DELETE", caminho: "/api/v1/edificios/:id", modulo: "cadastros", acao: "gerenciar" },
    { metodo: "GET", caminho: "/api/v1/imoveis", modulo: "cadastros", acao: "ler" },
    { metodo: "POST", caminho: "/api/v1/imoveis", modulo: "cadastros", acao: "escrever" },
    { metodo: "GET", caminho: "/api/v1/imoveis/:id", modulo: "cadastros", acao: "ler" },
    { metodo: "PATCH", caminho: "/api/v1/imoveis/:id", modulo: "cadastros", acao: "escrever" },
    {
      metodo: "PUT",
      caminho: "/api/v1/imoveis/:id/proprietarios",
      modulo: "cadastros",
      acao: "escrever",
    },
    { metodo: "DELETE", caminho: "/api/v1/imoveis/:id", modulo: "cadastros", acao: "gerenciar" },
    {
      metodo: "GET",
      caminho: "/api/v1/imoveis/:id/historico-codigo",
      modulo: "cadastros",
      acao: "ler",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/imoveis/:id/placas",
      modulo: "cadastros",
      acao: "ler",
    },
  ],
};
