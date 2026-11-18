import type { ModuleManifest } from "../nucleo/modulos.registry.js";

export const MANIFESTO_PRODUTIVIDADE: ModuleManifest = {
  nome: "produtividade",
  dependeDe: ["nucleo"],
  permissoes: [
    {
      acao: "ler",
      padrao: { gestor: true, financeiro: true, administrativo: true, comercial: true },
    },
    {
      acao: "escrever",
      padrao: { gestor: true, financeiro: true, administrativo: true, comercial: true },
    },
    {
      acao: "gerenciar",
      padrao: { gestor: true, financeiro: false, administrativo: true, comercial: false },
    },
  ],
  rotas: [
    { metodo: "GET", caminho: "/api/v1/kanban/quadros", modulo: "produtividade", acao: "ler" },
    {
      metodo: "POST",
      caminho: "/api/v1/kanban/quadros",
      modulo: "produtividade",
      acao: "escrever",
    },
    { metodo: "GET", caminho: "/api/v1/kanban/quadros/:id", modulo: "produtividade", acao: "ler" },
    {
      metodo: "PATCH",
      caminho: "/api/v1/kanban/quadros/:id",
      modulo: "produtividade",
      acao: "escrever",
    },
    {
      metodo: "DELETE",
      caminho: "/api/v1/kanban/quadros/:id",
      modulo: "produtividade",
      acao: "gerenciar",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/kanban/quadros/:id/colunas",
      modulo: "produtividade",
      acao: "escrever",
    },
    {
      metodo: "PATCH",
      caminho: "/api/v1/kanban/colunas/:id",
      modulo: "produtividade",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/kanban/quadros/:id/cards",
      modulo: "produtividade",
      acao: "escrever",
    },
    {
      metodo: "PATCH",
      caminho: "/api/v1/kanban/cards/:id",
      modulo: "produtividade",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/kanban/cards/:id/mover",
      modulo: "produtividade",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/kanban/cards/:id/checklist",
      modulo: "produtividade",
      acao: "escrever",
    },
    {
      metodo: "PATCH",
      caminho: "/api/v1/kanban/checklist/:id",
      modulo: "produtividade",
      acao: "escrever",
    },
    { metodo: "GET", caminho: "/api/v1/agenda/eventos", modulo: "produtividade", acao: "ler" },
    {
      metodo: "POST",
      caminho: "/api/v1/agenda/eventos",
      modulo: "produtividade",
      acao: "escrever",
    },
    {
      metodo: "PATCH",
      caminho: "/api/v1/agenda/eventos/:id",
      modulo: "produtividade",
      acao: "escrever",
    },
    {
      metodo: "DELETE",
      caminho: "/api/v1/agenda/eventos/:id",
      modulo: "produtividade",
      acao: "escrever",
    },
    { metodo: "GET", caminho: "/api/v1/agenda/ics", modulo: "produtividade", acao: "ler" },
    { metodo: "GET", caminho: "/api/v1/agenda/feed/:token", publica: true },
    { metodo: "POST", caminho: "/api/v1/agenda/token/revogar", somenteSessao: true },
  ],
};
