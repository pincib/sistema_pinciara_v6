import type { ModuleManifest } from "../nucleo/modulos.registry.js";

export const MANIFESTO_COMERCIAL: ModuleManifest = {
  nome: "comercial",
  dependeDe: ["nucleo", "cadastros"],
  permissoes: [
    {
      acao: "ler",
      padrao: { gestor: true, financeiro: false, administrativo: true, comercial: true },
    },
    {
      acao: "escrever",
      padrao: { gestor: true, financeiro: false, administrativo: false, comercial: true },
    },
    {
      acao: "gerenciar",
      padrao: { gestor: true, financeiro: false, administrativo: false, comercial: false },
    },
  ],
  rotas: [
    { metodo: "GET", caminho: "/api/v1/leads", modulo: "comercial", acao: "ler" },
    { metodo: "POST", caminho: "/api/v1/leads", modulo: "comercial", acao: "escrever" },
    { metodo: "GET", caminho: "/api/v1/leads/:id", modulo: "comercial", acao: "ler" },
    { metodo: "PATCH", caminho: "/api/v1/leads/:id", modulo: "comercial", acao: "escrever" },
    { metodo: "DELETE", caminho: "/api/v1/leads/:id", modulo: "comercial", acao: "gerenciar" },
    {
      metodo: "POST",
      caminho: "/api/v1/leads/:id/etapa",
      modulo: "comercial",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/leads/:id/perder",
      modulo: "comercial",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/leads/:id/reativar",
      modulo: "comercial",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/leads/:id/interacoes",
      modulo: "comercial",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/leads/:id/follow-ups",
      modulo: "comercial",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/follow-ups/:id/concluir",
      modulo: "comercial",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/follow-ups/:id/cancelar",
      modulo: "comercial",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/leads/:id/reatribuir",
      modulo: "comercial",
      acao: "gerenciar",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/leads/:id/corrigir",
      modulo: "comercial",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/leads/:id/promover",
      modulo: "comercial",
      acao: "escrever",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/leads/:id/imoveis-semelhantes",
      modulo: "comercial",
      acao: "ler",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/leads/por-imovel/:imovelId",
      modulo: "comercial",
      acao: "ler",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/leads/:id/notificar-oportunidade",
      modulo: "comercial",
      acao: "escrever",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/leads/:id/whatsapp",
      modulo: "comercial",
      acao: "ler",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/leads/:id/whatsapp/registro",
      modulo: "comercial",
      acao: "escrever",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/comercial/contatos-invalidos",
      modulo: "comercial",
      acao: "ler",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/comercial/modelos/followup",
      modulo: "comercial",
      acao: "ler",
    },
    {
      metodo: "PUT",
      caminho: "/api/v1/comercial/modelos/followup",
      modulo: "comercial",
      acao: "escrever",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/comercial/rodizio",
      modulo: "comercial",
      acao: "ler",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/comercial/sla/processar",
      modulo: "comercial",
      acao: "gerenciar",
    },
  ],
};
