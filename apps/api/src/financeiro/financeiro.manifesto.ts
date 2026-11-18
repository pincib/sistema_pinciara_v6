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
    {
      metodo: "POST",
      caminho: "/api/v1/financeiro/competencias/:comp/gerar-cobrancas",
      modulo: "financeiro",
      acao: "gerenciar",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/financeiro/cobrancas",
      modulo: "financeiro",
      acao: "ler",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/financeiro/cobrancas/:id",
      modulo: "financeiro",
      acao: "ler",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/financeiro/cobrancas/:id/rubricas",
      modulo: "financeiro",
      acao: "escrever",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/financeiro/encargos/simulacao",
      modulo: "financeiro",
      acao: "ler",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/financeiro/cobrancas/:id/baixas",
      modulo: "financeiro",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/financeiro/baixas/:id/estorno",
      modulo: "financeiro",
      acao: "gerenciar",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/financeiro/razao",
      modulo: "financeiro",
      acao: "ler",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/financeiro/razao/verificacao",
      modulo: "financeiro",
      acao: "gerenciar",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/financeiro/irrf-faixas",
      modulo: "financeiro",
      acao: "ler",
    },
    {
      metodo: "PUT",
      caminho: "/api/v1/financeiro/irrf-faixas",
      modulo: "financeiro",
      acao: "gerenciar",
      somenteGestor: true,
    },
    {
      metodo: "GET",
      caminho: "/api/v1/financeiro/repasses",
      modulo: "financeiro",
      acao: "ler",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/financeiro/repasses/:id/autorizar",
      modulo: "financeiro",
      acao: "gerenciar",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/financeiro/repasses/:id/transferir",
      modulo: "financeiro",
      acao: "gerenciar",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/financeiro/despesas",
      modulo: "financeiro",
      acao: "ler",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/financeiro/despesas",
      modulo: "financeiro",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/financeiro/despesas/recorrentes",
      modulo: "financeiro",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/financeiro/despesas/:id/pagar",
      modulo: "financeiro",
      acao: "escrever",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/financeiro/despesas/:id/cancelar",
      modulo: "financeiro",
      acao: "escrever",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/financeiro/inadimplencia",
      modulo: "financeiro",
      acao: "ler",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/financeiro/regua/executar",
      modulo: "financeiro",
      acao: "escrever",
    },
    {
      metodo: "GET",
      caminho: "/api/v1/financeiro/regua",
      modulo: "financeiro",
      acao: "ler",
    },
  ],
};
