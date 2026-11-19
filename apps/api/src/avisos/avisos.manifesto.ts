import type { ModuleManifest } from "../nucleo/modulos.registry.js";

export const MANIFESTO_AVISOS: ModuleManifest = {
  nome: "avisos",
  dependeDe: ["nucleo"],
  permissoes: [],
  rotas: [
    { metodo: "GET", caminho: "/api/v1/avisos", somenteSessao: true },
    { metodo: "GET", caminho: "/api/v1/avisos/contador", somenteSessao: true },
    { metodo: "POST", caminho: "/api/v1/avisos/lidos", somenteSessao: true },
    { metodo: "POST", caminho: "/api/v1/avisos/:id/lido", somenteSessao: true },
    { metodo: "GET", caminho: "/api/v1/avisos/preferencias", somenteSessao: true },
    { metodo: "PUT", caminho: "/api/v1/avisos/preferencias", somenteSessao: true },
  ],
};
