import type { ItemMigalha } from "./Migalhas.js";

export function calcularMigalhas(pathname: string): ItemMigalha[] {
  if (pathname === "/" || pathname === "") {
    return [{ texto: "Início" }];
  }
  if (pathname.startsWith("/admin")) {
    return [{ texto: "Início", para: "/" }, { texto: "Administração" }];
  }
  if (pathname.startsWith("/cadastros/imoveis")) {
    return [
      { texto: "Início", para: "/" },
      { texto: "Imóveis", para: "/cadastros/imoveis" },
      ...(pathname.endsWith("/novo")
        ? [{ texto: "Novo imóvel" }]
        : pathname !== "/cadastros/imoveis"
          ? [{ texto: "Ficha" }]
          : []),
    ];
  }
  if (pathname.startsWith("/cadastros/pessoas")) {
    return [
      { texto: "Início", para: "/" },
      { texto: "Pessoas", para: "/cadastros/pessoas" },
      ...(pathname.endsWith("/nova")
        ? [{ texto: "Nova pessoa" }]
        : pathname !== "/cadastros/pessoas"
          ? [{ texto: "Ficha" }]
          : []),
    ];
  }
  if (pathname.startsWith("/cadastros/edificios")) {
    return [{ texto: "Início", para: "/" }, { texto: "Edifícios" }];
  }
  if (pathname.startsWith("/cadastros/pendentes")) {
    return [{ texto: "Início", para: "/" }, { texto: "Pendentes" }];
  }
  if (pathname.startsWith("/cadastros/importacao")) {
    return [{ texto: "Início", para: "/" }, { texto: "Importação CSV" }];
  }
  if (pathname.startsWith("/cadastros/placas")) {
    return [{ texto: "Início", para: "/" }, { texto: "Placas" }];
  }
  if (pathname.startsWith("/contratos")) {
    return [
      { texto: "Início", para: "/" },
      { texto: "Contratos", para: "/contratos" },
      ...(pathname.endsWith("/novo")
        ? [{ texto: "Novo contrato" }]
        : pathname !== "/contratos"
          ? [{ texto: "Ficha" }]
          : []),
    ];
  }
  if (pathname.startsWith("/financeiro")) {
    return [{ texto: "Início", para: "/" }, { texto: "Financeiro" }];
  }
  if (pathname.startsWith("/conciliacao")) {
    return [
      { texto: "Início", para: "/" },
      { texto: "Financeiro", para: "/financeiro" },
      { texto: "Conciliação bancária" },
    ];
  }
  if (pathname.startsWith("/integracoes")) {
    return [
      { texto: "Início", para: "/" },
      { texto: "Administração", para: "/admin" },
      { texto: "Integrações" },
    ];
  }
  if (pathname.startsWith("/comercial")) {
    return [
      { texto: "Início", para: "/" },
      { texto: "Comercial", para: "/comercial" },
      ...(pathname !== "/comercial" ? [{ texto: "Ficha do lead" }] : []),
    ];
  }
  if (pathname.startsWith("/operacoes")) {
    return [{ texto: "Início", para: "/" }, { texto: "Operações" }];
  }
  if (pathname.startsWith("/produtividade")) {
    return [{ texto: "Início", para: "/" }, { texto: "Produtividade" }];
  }
  if (pathname.startsWith("/negocios")) {
    return [
      { texto: "Início", para: "/" },
      { texto: "Negócios", para: "/negocios" },
      ...(pathname !== "/negocios" ? [{ texto: "Proprietário" }] : []),
    ];
  }
  if (pathname.startsWith("/dashboards")) {
    return [{ texto: "Início", para: "/" }, { texto: "Dashboards" }];
  }
  if (pathname.startsWith("/ajuda")) {
    return [{ texto: "Início", para: "/" }, { texto: "Ajuda" }];
  }
  if (pathname.startsWith("/avisos")) {
    return [{ texto: "Início", para: "/" }, { texto: "Avisos" }];
  }
  return [{ texto: "Início", para: "/" }, { texto: pathname.slice(1) }];
}
