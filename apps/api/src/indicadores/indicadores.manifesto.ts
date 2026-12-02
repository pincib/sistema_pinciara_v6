import type { ModuleManifest } from "../nucleo/modulos.registry.js";

export const MANIFESTO_INDICADORES: ModuleManifest = {
  nome: "indicadores",
  dependeDe: ["nucleo"],
  permissoes: [
    {
      acao: "ler",
      padrao: { gestor: true, financeiro: false, administrativo: false, comercial: false },
    },
  ],
  rotas: [
    { metodo: "GET", caminho: "/api/v1/indicadores/inicio", somenteSessao: true },
    { metodo: "GET", caminho: "/api/v1/indicadores/financeiro", somenteGestor: true },
    {
      metodo: "GET",
      caminho: "/api/v1/indicadores/comercial",
      modulo: "indicador_comercial",
      acao: "ler",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/indicadores/administrativo",
      modulo: "indicador_comercial",
      acao: "ler",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/indicadores/proprietarios",
      modulo: "indicador_comercial",
      acao: "ler",
    },
  ],
};
