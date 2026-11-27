import type { ModuleManifest } from "../nucleo/modulos.registry.js";

export const MANIFESTO_JOBS: ModuleManifest = {
  nome: "jobs",
  dependeDe: ["nucleo"],
  permissoes: [],
  rotas: [
    { metodo: "GET", caminho: "/api/v1/jobs/executar-diario", somenteCron: true },
    { metodo: "POST", caminho: "/api/v1/jobs/ciclo-bimestral", somenteCron: true },
    { metodo: "POST", caminho: "/api/v1/jobs/alertas-vencimento", somenteCron: true },
  ],
};
