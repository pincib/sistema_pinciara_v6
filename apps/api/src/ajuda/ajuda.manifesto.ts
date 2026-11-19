import type { ModuleManifest } from "../nucleo/modulos.registry.js";

export const MANIFESTO_AJUDA: ModuleManifest = {
  nome: "ajuda",
  dependeDe: ["nucleo"],
  permissoes: [],
  rotas: [
    { metodo: "GET", caminho: "/api/v1/ajuda/guia", somenteSessao: true },
    { metodo: "PUT", caminho: "/api/v1/ajuda/marcas/:bloco", somenteSessao: true },
  ],
};
