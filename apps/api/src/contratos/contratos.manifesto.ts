import type { ModuleManifest } from "../nucleo/modulos.registry.js";

export const MANIFESTO_CONTRATOS: ModuleManifest = {
  nome: "contratos",
  dependeDe: ["nucleo", "cadastros"],
  permissoes: [
    {
      acao: "ler",
      padrao: { gestor: true, financeiro: true, administrativo: true, comercial: true },
    },
    {
      acao: "escrever",
      padrao: { gestor: true, financeiro: true, administrativo: true, comercial: false },
    },
    {
      acao: "gerenciar",
      padrao: { gestor: true, financeiro: false, administrativo: true, comercial: false },
    },
  ],
  rotas: [
    { metodo: "GET", caminho: "/api/v1/contratos", modulo: "contratos", acao: "ler" },
    { metodo: "POST", caminho: "/api/v1/contratos", modulo: "contratos", acao: "escrever" },
    { metodo: "GET", caminho: "/api/v1/contratos/:id", modulo: "contratos", acao: "ler" },
    { metodo: "PATCH", caminho: "/api/v1/contratos/:id", modulo: "contratos", acao: "escrever" },
    { metodo: "DELETE", caminho: "/api/v1/contratos/:id", modulo: "contratos", acao: "gerenciar" },
    {
      metodo: "PUT",
      caminho: "/api/v1/contratos/:id/inquilinos",
      modulo: "contratos",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/contratos/:id/ativar",
      modulo: "contratos",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/contratos/:id/garantias",
      modulo: "contratos",
      acao: "escrever",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/garantias/pendencias",
      modulo: "contratos",
      acao: "ler",
    },
    {
      metodo: "PATCH",
      caminho: "/api/v1/garantias/:id",
      modulo: "contratos",
      acao: "escrever",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/indices-economicos",
      modulo: "contratos",
      acao: "ler",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/indices-economicos",
      modulo: "contratos",
      acao: "gerenciar",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/contratos/a-reajustar",
      modulo: "contratos",
      acao: "ler",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/contratos/:id/reajustes",
      modulo: "contratos",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/contratos/:id/aditivos",
      modulo: "contratos",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/contratos/:id/rescisao/simulacao",
      modulo: "contratos",
      acao: "ler",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/contratos/:id/rescisao",
      modulo: "contratos",
      acao: "escrever",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/contratos/:id/linha-do-tempo",
      modulo: "contratos",
      acao: "ler",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/contratos/:id/documentos/modelo.pdf",
      modulo: "contratos",
      acao: "ler",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/contratos/:id/reajustes/:reajusteId/carta.pdf",
      modulo: "contratos",
      acao: "ler",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/modelos-contrato",
      modulo: "contratos",
      acao: "ler",
    },
    {
      metodo: "PUT",
      caminho: "/api/v1/modelos-contrato/:id",
      modulo: "contratos",
      acao: "gerenciar",
    },
  ],
};
