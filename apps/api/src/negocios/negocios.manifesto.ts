import type { ModuleManifest } from "../nucleo/modulos.registry.js";

export const MANIFESTO_NEGOCIOS: ModuleManifest = {
  nome: "negocios",
  dependeDe: ["cadastros", "placas", "comercial"],
  permissoes: [
    {
      acao: "ler",
      padrao: { gestor: true, financeiro: false, administrativo: true, comercial: false },
    },
    {
      acao: "escrever",
      padrao: { gestor: true, financeiro: false, administrativo: true, comercial: false },
    },
    {
      acao: "gerenciar",
      padrao: { gestor: true, financeiro: false, administrativo: false, comercial: false },
    },
  ],
  rotas: [
    {
      metodo: "GET",
      caminho: "/api/v1/negocios/atualizacao/quadro",
      modulo: "negocios",
      acao: "ler",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/negocios/atualizacao/ciclo",
      modulo: "negocios",
      acao: "ler",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/negocios/atualizacao/ciclos",
      modulo: "negocios",
      acao: "gerenciar",
    },
    {
      metodo: "PATCH",
      caminho: "/api/v1/negocios/atualizacao/ciclo",
      modulo: "negocios",
      acao: "gerenciar",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/negocios/atualizacao/cartoes/:id/mover",
      modulo: "negocios",
      acao: "escrever",
    },
    {
      metodo: "PUT",
      caminho: "/api/v1/negocios/atualizacao/proprietarios/:id/etiqueta",
      modulo: "negocios",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/negocios/atualizacao/proprietarios/:id/reativar-imoveis",
      modulo: "negocios",
      acao: "escrever",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/negocios/atualizacao/proprietarios/:id/whatsapp",
      modulo: "negocios",
      acao: "ler",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/negocios/atualizacao/proprietarios/:id/whatsapp/registro",
      modulo: "negocios",
      acao: "escrever",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/negocios/modelos/atualizacao-bimestral",
      modulo: "negocios",
      acao: "ler",
    },
    {
      metodo: "PUT",
      caminho: "/api/v1/negocios/modelos/atualizacao-bimestral",
      modulo: "negocios",
      acao: "gerenciar",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/negocios/placas/quadro",
      modulo: "placas",
      acao: "ler",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/negocios/placas/:id/mover",
      modulo: "placas",
      acao: "escrever",
    },
  ],
};
