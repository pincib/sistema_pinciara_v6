import type { ModuleManifest } from "../nucleo/modulos.registry.js";

export const MANIFESTO_FINANCEIRO: ModuleManifest = {
  nome: "financeiro",
  dependeDe: ["nucleo", "cadastros", "contratos"],
  permissoes: [
    {
      acao: "ler",
      padrao: { gestor: true, financeiro: true, administrativo: true, comercial: false },
    },
    {
      acao: "escrever",
      padrao: { gestor: true, financeiro: true, administrativo: false, comercial: false },
    },
    {
      acao: "gerenciar",
      padrao: { gestor: true, financeiro: true, administrativo: false, comercial: false },
    },
  ],
  rotas: [
    {
      metodo: "GET",
      caminho: "/api/v1/financeiro/feriados",
      modulo: "financeiro",
      acao: "ler",
    },
    {
      metodo: "PUT",
      caminho: "/api/v1/financeiro/feriados",
      modulo: "financeiro",
      acao: "gerenciar",
    },
  ],
};
