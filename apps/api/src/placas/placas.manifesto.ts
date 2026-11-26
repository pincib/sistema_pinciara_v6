import type { ModuleManifest } from "../nucleo/modulos.registry.js";

export const MANIFESTO_PLACAS: ModuleManifest = {
  nome: "placas",
  dependeDe: ["cadastros"],
  permissoes: [
    {
      acao: "ler",
      padrao: { gestor: true, financeiro: false, administrativo: true, comercial: true },
    },
    {
      acao: "escrever",
      padrao: { gestor: true, financeiro: false, administrativo: true, comercial: true },
    },
    {
      acao: "gerenciar",
      padrao: { gestor: true, financeiro: false, administrativo: true, comercial: false },
    },
  ],
  rotas: [
    { metodo: "GET", caminho: "/api/v1/placas", modulo: "placas", acao: "ler" },
    { metodo: "POST", caminho: "/api/v1/placas", modulo: "placas", acao: "escrever" },
    { metodo: "GET", caminho: "/api/v1/placas/minimos", modulo: "placas", acao: "ler" },
    { metodo: "PUT", caminho: "/api/v1/placas/minimos", modulo: "placas", acao: "gerenciar" },
    { metodo: "DELETE", caminho: "/api/v1/placas/minimos", modulo: "placas", acao: "gerenciar" },
    {
      metodo: "POST",
      caminho: "/api/v1/placas/minimos/criar-faltantes",
      modulo: "placas",
      acao: "escrever",
    },
    { metodo: "GET", caminho: "/api/v1/placas/:id", modulo: "placas", acao: "ler" },
    { metodo: "PATCH", caminho: "/api/v1/placas/:id", modulo: "placas", acao: "escrever" },
    { metodo: "DELETE", caminho: "/api/v1/placas/:id", modulo: "placas", acao: "gerenciar" },
    { metodo: "POST", caminho: "/api/v1/placas/:id/mover", modulo: "placas", acao: "escrever" },
    {
      metodo: "GET",
      caminho: "/api/v1/placas/:id/movimentos",
      modulo: "placas",
      acao: "ler",
    },
  ],
};
