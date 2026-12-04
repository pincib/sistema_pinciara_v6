import type { FinalidadeImovel, TipoImovel } from "./imoveis.schemas.js";

// Colunas jsonb já existentes em imovel_detalhes.
export type ColunaComodidade = "infraestrutura" | "servicos" | "lazer" | "social" | "intima";

export interface GrupoComodidades {
  titulo: string;
  coluna: ColunaComodidade;
  itens: { chave: string; rotulo: string }[];
}

// Armários e Piso não têm coluna própria: chaves prefixadas (armario_, piso_) vão em intima/infraestrutura.
function g(
  titulo: string,
  coluna: ColunaComodidade,
  rotulos: string[],
  prefixo = "",
): GrupoComodidades {
  return {
    titulo,
    coluna,
    itens: rotulos.map((rotulo) => ({
      chave:
        prefixo +
        rotulo
          .normalize("NFD")
          .replace(/[̀-ͯ]/g, "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "_")
          .replace(/^_|_$/g, ""),
      rotulo,
    })),
  };
}

const PISOS = [
  "Aquecido",
  "Ardósia",
  "Bloquete",
  "Carpete",
  "Carpete de acrílico",
  "Carpete de madeira",
  "Carpete de nylon",
  "Cerâmica",
  "Cimento queimado",
  "Contrapiso",
  "Emborrachado",
  "Granito",
  "Laminado",
  "Mármore",
  "Porcelanato",
  "Tábua",
  "Taco de madeira",
  "Vinílico",
];

const RESIDENCIAL: GrupoComodidades[] = [
  g("Infraestrutura", "infraestrutura", [
    "Água",
    "Alarme",
    "Ar condicionado",
    "Aquecimento de água à gás",
    "Aquecimento de água c/ energia solar",
    "Calefação",
    "Depósito",
    "Elevador",
    "Energia",
    "Esgoto",
    "Gerador",
    "Imóvel no litoral",
    "Imóvel sem condomínio",
    "Interfone",
    "Internet",
    "Jardim de inverno",
    "Lareira",
    "Mezanino",
    "Mobiliado",
    "Pavimentação",
    "Pé direito duplo",
    "Placas fotovoltaicas",
    "Portão eletrônico",
    "Semi-Mobiliado",
    "Terraço",
    "TV a cabo",
    "Vaga de carro elétrico",
  ]),
  g("Serviços", "servicos", [
    "Área de serviço",
    "Ban. de empregada",
    "Copa",
    "Caseiro",
    "Cozinha",
    "Despensa",
    "Dorm. Empregada",
    "Edícula",
    "Lavanderia",
    "Zelador",
  ]),
  g("Lazer", "lazer", [
    "Adega",
    "Campo de futebol",
    "Churrasqueira",
    "Ofurô",
    "Piscina",
    "Playground",
    "Quadra de Tênis",
    "Quadra Poliesportiva",
    "Quintal",
    "Sauna",
    "Solarium",
    "Varanda gourmet",
    "Vestiário",
  ]),
  g("Social", "social", ["Aceita Pet", "Escritório", "Sacada", "Varanda"]),
  g("Íntima", "intima", ["Hidromassagem", "Dormitório reversível"]),
  g(
    "Armários",
    "intima",
    [
      "Área de serviço",
      "Banheiro",
      "Closet",
      "Corredor",
      "Cozinha",
      "Dormitórios",
      "Dorm. Empregada",
      "Escritório",
      "Home theater/cinema",
      "Sala",
    ],
    "armario_",
  ),
  g("Piso", "infraestrutura", PISOS, "piso_"),
];

const COMERCIAL: GrupoComodidades[] = [
  g("Infraestrutura", "infraestrutura", [
    "Alarme",
    "Ar condicionado",
    "Calefação",
    "Depósito",
    "Divisória",
    "Elevador",
    "Gerador",
    "Imóvel no litoral",
    "Interfone",
    "Internet",
    "Mezanino",
    "Mobiliado",
    "Pé direito duplo",
    "Placas fotovoltaicas",
    "Portão eletrônico",
    "Semi-Mobiliado",
    "TV a cabo",
    "Vaga de carro elétrico",
  ]),
  g("Serviços", "servicos", ["Copa", "Cozinha", "Recepção", "Zelador"]),
  g("Social", "social", ["Escritório", "Sacada"]),
  g("Armários", "intima", ["Cozinha", "Escritório"], "armario_"),
  g("Piso", "infraestrutura", [...PISOS, "Piso elevado", "Piso frio"], "piso_"),
];

const GALPAO: GrupoComodidades[] = [
  g("Infraestrutura", "infraestrutura", [
    "220V",
    "330V",
    "Bifásico",
    "Trifásico",
    "Água",
    "Alarme",
    "Ar condicionado",
    "Cabine Primária",
    "Calefação",
    "Depósito",
    "Divisória",
    "Doca",
    "Energia",
    "Esgoto",
    "Estação gás",
    "Gerador",
    "Imóvel no litoral",
    "Interfone",
    "Internet",
    "Mezanino",
    "Mobiliado",
    "Pavimentação",
    "Placas fotovoltaicas",
    "Ponte Rolante",
    "Porta de entrada para caminhão",
    "Portão eletrônico",
    "Semi-Mobiliado",
    "TV a cabo",
    "Vaga de carro elétrico",
  ]),
  g("Serviços", "servicos", ["Copa", "Caseiro", "Cozinha", "Guarita", "Lavanderia", "Refeitório"]),
  g("Lazer", "lazer", ["Vestiário"]),
  g("Social", "social", ["Escritório"]),
  g("Piso", "infraestrutura", ["Piso elevado", "Piso frio"], "piso_"),
];

/** "ambos" usa o catálogo residencial (mais completo). */
export function comodidadesPara(
  finalidade: FinalidadeImovel,
  tipo: TipoImovel,
): GrupoComodidades[] {
  if (finalidade !== "comercial") return RESIDENCIAL;
  return tipo === "galpao" ? GALPAO : COMERCIAL;
}
