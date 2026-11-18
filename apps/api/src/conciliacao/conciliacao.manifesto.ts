import type { ModuleManifest } from "../nucleo/modulos.registry.js";

export const MANIFESTO_CONCILIACAO: ModuleManifest = {
  nome: "conciliacao",
  dependeDe: ["nucleo", "financeiro"],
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
      caminho: "/api/v1/conciliacao/arquivos",
      modulo: "conciliacao",
      acao: "ler",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/conciliacao/arquivos",
      modulo: "conciliacao",
      acao: "escrever",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/conciliacao/itens",
      modulo: "conciliacao",
      acao: "ler",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/conciliacao/itens/:id/resolver",
      modulo: "conciliacao",
      acao: "escrever",
    },
  ],
};
