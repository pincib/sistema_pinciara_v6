import type { ModuleManifest } from "../nucleo/modulos.registry.js";

export const MANIFESTO_INTEGRACOES: ModuleManifest = {
  nome: "integracoes",
  dependeDe: ["nucleo"],
  permissoes: [
    {
      acao: "ler",
      padrao: { gestor: true, financeiro: false, administrativo: false, comercial: false },
    },
    {
      acao: "gerenciar",
      padrao: { gestor: true, financeiro: false, administrativo: false, comercial: false },
    },
  ],
  rotas: [
    {
      metodo: "GET",
      caminho: "/api/v1/integracoes",
      modulo: "integracoes",
      acao: "gerenciar",
      somenteGestor: true,
    },
    {
      metodo: "POST",
      caminho: "/api/v1/integracoes/:nome/teste",
      modulo: "integracoes",
      acao: "gerenciar",
      somenteGestor: true,
    },
  ],
};
