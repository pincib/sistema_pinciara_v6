import type { AcaoPermissaoSistema } from "@pinciara/shared";
import { moduloAtivoSessao, type RespostaSessao, temPermissaoSessao } from "../api/cliente.js";

export interface SubitemMenuShell {
  id: string;
  rotulo: string;
  para: string;
  modulo: string;
  acao?: AcaoPermissaoSistema;
}

export interface ItemMenuShell {
  id: string;
  rotulo: string;
  para?: string;
  modulo: string;
  acao?: AcaoPermissaoSistema;
  somenteGestor?: boolean;
  semRestricaoPermissao?: boolean;
  subitens?: SubitemMenuShell[];
}

export const ITENS_MENU_SHELL: readonly ItemMenuShell[] = [
  {
    id: "inicio",
    rotulo: "Início",
    para: "/",
    modulo: "nucleo",
    semRestricaoPermissao: true,
  },
  {
    id: "cadastros",
    rotulo: "Cadastros",
    modulo: "cadastros",
    subitens: [
      { id: "cad-imoveis", rotulo: "Imóveis", para: "/cadastros/imoveis", modulo: "cadastros" },
      {
        id: "cad-edificios",
        rotulo: "Edifícios",
        para: "/cadastros/edificios",
        modulo: "cadastros",
      },
      { id: "cad-pessoas", rotulo: "Pessoas", para: "/cadastros/pessoas", modulo: "cadastros" },
      { id: "cad-placas", rotulo: "Placas", para: "/cadastros/placas", modulo: "placas" },
      {
        id: "cad-pendentes",
        rotulo: "Pendentes",
        para: "/cadastros/pendentes",
        modulo: "cadastros",
      },
      {
        id: "cad-importacao",
        rotulo: "Importação",
        para: "/cadastros/importacao",
        modulo: "cadastros",
        acao: "escrever",
      },
    ],
  },
  { id: "comercial", rotulo: "Comercial", para: "/comercial", modulo: "comercial" },
  { id: "contratos", rotulo: "Contratos", para: "/contratos", modulo: "contratos" },
  { id: "financeiro", rotulo: "Financeiro", para: "/financeiro", modulo: "financeiro" },
  { id: "operacoes", rotulo: "Operações", para: "/operacoes", modulo: "operacoes" },
  {
    id: "produtividade",
    rotulo: "Produtividade",
    para: "/produtividade",
    modulo: "produtividade",
  },
  { id: "negocios", rotulo: "Negócios", para: "/negocios", modulo: "negocios" },
  {
    id: "dashboards",
    rotulo: "Dashboards",
    para: "/dashboards",
    modulo: "indicadores",
    somenteGestor: true,
  },
  {
    id: "admin",
    rotulo: "Administração",
    para: "/admin",
    modulo: "nucleo",
    somenteGestor: true,
  },
  {
    id: "ajuda",
    rotulo: "Ajuda",
    para: "/ajuda",
    modulo: "ajuda",
    semRestricaoPermissao: true,
  },
];

export function filtrarItensMenu(sessao: RespostaSessao): ItemMenuShell[] {
  const ehGestor = sessao.usuario.perfil === "gestor";
  const resultado: ItemMenuShell[] = [];

  for (const item of ITENS_MENU_SHELL) {
    if (item.somenteGestor && !ehGestor) {
      continue;
    }

    if (item.subitens) {
      const subitensVisiveis = item.subitens.filter((sub) =>
        temPermissaoSessao(sessao, sub.modulo, sub.acao ?? "ler"),
      );
      if (subitensVisiveis.length > 0) {
        resultado.push({ ...item, subitens: subitensVisiveis });
      }
      continue;
    }

    if (item.semRestricaoPermissao) {
      if (item.modulo === "nucleo" || moduloAtivoSessao(sessao, item.modulo)) {
        resultado.push(item);
      }
      continue;
    }

    if (temPermissaoSessao(sessao, item.modulo, item.acao ?? "ler")) {
      resultado.push(item);
    }
  }

  return resultado;
}

export function particionarMenuOverflow(
  itens: ItemMenuShell[],
  maxDiretos: number,
): { diretos: ItemMenuShell[]; excedentes: ItemMenuShell[] } {
  const limite = Math.max(2, maxDiretos);
  if (itens.length <= limite) {
    return { diretos: itens, excedentes: [] };
  }
  const qtdDiretos = limite - 1;
  return {
    diretos: itens.slice(0, qtdDiretos),
    excedentes: itens.slice(qtdDiretos),
  };
}

export function rotaCorrespondeItem(pathname: string, item: ItemMenuShell): boolean {
  if (item.para) {
    if (item.para === "/") {
      return pathname === "/";
    }
    return pathname === item.para || pathname.startsWith(`${item.para}/`);
  }
  return Boolean(
    item.subitens?.some((sub) => pathname === sub.para || pathname.startsWith(`${sub.para}/`)),
  );
}
