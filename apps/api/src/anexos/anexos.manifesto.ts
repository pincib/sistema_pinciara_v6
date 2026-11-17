import type { ModuleManifest } from "../nucleo/modulos.registry.js";

export const MANIFESTO_ANEXOS: ModuleManifest = {
  nome: "anexos",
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
    { metodo: "GET", caminho: "/api/v1/anexos", somenteSessao: true },
    { metodo: "POST", caminho: "/api/v1/anexos/sessoes", somenteSessao: true },
    { metodo: "POST", caminho: "/api/v1/anexos/:id/confirmar", somenteSessao: true },
    { metodo: "GET", caminho: "/api/v1/anexos/:id", somenteSessao: true },
    { metodo: "GET", caminho: "/api/v1/anexos/:id/download", somenteSessao: true },
    { metodo: "DELETE", caminho: "/api/v1/anexos/:id", somenteSessao: true },
  ],
};
