import type { FinalidadeImovel, TipoImovel } from "./imoveis.schemas.js";

export type SecaoCaracteristica = "caracteristicas" | "metragem" | "estrutura" | "confidencial";

export interface CampoCaracteristica {
  chave: string;
  rotulo: string;
  secao: SecaoCaracteristica;
  tipo: "texto" | "numero" | "opcoes" | "texto_longo";
  opcoes?: string[];
}

const SIM_NAO = ["Sim", "Não"];

function c(
  secao: SecaoCaracteristica,
  chave: string,
  rotulo: string,
  tipo: CampoCaracteristica["tipo"] = "texto",
  opcoes?: string[],
): CampoCaracteristica {
  return opcoes ? { chave, rotulo, secao, tipo, opcoes } : { chave, rotulo, secao, tipo };
}

// shortcut: opções dos selects "Não informado" inferidas (as prints não mostram as listas); ajustar quando a imobiliária confirmar.
const GERAIS: CampoCaracteristica[] = [
  c("caracteristicas", "referencia_alternativa", "Referência alternativa"),
  c("caracteristicas", "captou_pretensao", "Captou qual pretensão", "opcoes", [
    "Venda/Locação",
    "Somente venda",
    "Somente locação",
  ]),
  c("caracteristicas", "padrao", "Padrão", "opcoes", ["Baixo", "Médio", "Alto", "Luxo"]),
  c("caracteristicas", "padrao_localizacao", "Padrão da localização", "opcoes", [
    "Baixo",
    "Médio",
    "Alto",
    "Nobre",
  ]),
  c("caracteristicas", "situacao", "Situação do imóvel", "opcoes", [
    "Na planta",
    "Em construção",
    "Novo",
    "Usado",
  ]),
  c(
    "caracteristicas",
    "autorizado_comercializacao",
    "Autorizado para comercialização",
    "opcoes",
    SIM_NAO,
  ),
  c("caracteristicas", "exclusividade", "Exclusividade", "opcoes", SIM_NAO),
  c("caracteristicas", "ano_construcao", "Ano de construção", "numero"),
  c("caracteristicas", "ano_reforma", "Ano de reforma", "numero"),
  c("caracteristicas", "usou_fgts_3_anos", "Usou FGTS nos últimos 3 anos?", "opcoes", SIM_NAO),
  c("caracteristicas", "aceita_financiamento", "Aceita financiamento", "opcoes", SIM_NAO),
  c("caracteristicas", "zoneamento", "Zoneamento"),
  c("confidencial", "numero_matricula", "Número da matrícula"),
  c("confidencial", "cartorio", "Cartório"),
  c("confidencial", "codigo_rede_eletricidade", "Código da rede de eletricidade"),
  c("confidencial", "codigo_rede_agua", "Código da rede de água"),
  c("confidencial", "titulos_direitos", "Títulos/Direitos", "opcoes", [
    "Escritura",
    "Promessa de compra e venda",
    "Cessão de direitos",
    "Usucapião",
    "Outro",
  ]),
  c("confidencial", "aprovado_orgao_ambiental", "Aprovado órgão ambiental", "opcoes", SIM_NAO),
  c("confidencial", "projeto_aprovado", "Projeto aprovado", "opcoes", SIM_NAO),
  c("confidencial", "obs_documentacao", "Observações da documentação", "texto_longo"),
];

const m = (
  chave: string,
  rotulo: string,
  tipo: CampoCaracteristica["tipo"] = "texto",
  opcoes?: string[],
) => c("metragem", chave, rotulo, tipo, opcoes);
const AREA_TOTAL = m("area_total", "Área total (m²)");
const AREA_UTIL = m("area_util", "Área útil (m²)");
const AREA_TERRENO = m("area_terreno", "Área do terreno (m²)");
const AREA_CONSTRUIDA = m("area_construida", "Área construída (m²)");
const DIMENSAO = m("dimensao_terreno", "Dimensão do terreno");
const VAO = m("vao_livre", "Vão livre (m)");
const POS_SOLAR = m("posicao_solar", "Posição solar/Face", "opcoes", [
  "Norte",
  "Sul",
  "Leste",
  "Oeste",
  "Nascente",
  "Poente",
]);
const POSICAO = m("posicao", "Posição", "opcoes", ["Frente", "Fundos", "Lateral", "Meio"]);
const ISOLAMENTO = m("isolamento", "Isolamento", "opcoes", ["Murado", "Cercado", "Sem isolamento"]);
const MODO_ISOL = m("modo_isolamento", "Modo isolamento", "opcoes", ["Total", "Parcial"]);
const TOPOGRAFIA = m("topografia", "Topografia", "opcoes", [
  "Plano",
  "Aclive",
  "Declive",
  "Irregular",
]);

const PE_DIREITO = c("estrutura", "altura_pe_direito", "Altura do pé direito (m)");
const N_ANDARES = c("estrutura", "n_andares", "Nº de andares", "numero");
const N_ANDAR = c("estrutura", "n_andar", "Nº do andar", "numero");

const TIPOS_COM_TERRENO: TipoImovel[] = ["casa", "chacara", "terreno", "ilha"];

/** Campos extras do cadastro conforme finalidade e tipo ("ambos" segue residencial). */
export function caracteristicasPara(
  finalidade: FinalidadeImovel,
  tipo: TipoImovel,
): CampoCaracteristica[] {
  let especificos: CampoCaracteristica[];
  if (finalidade === "comercial" && tipo === "galpao") {
    especificos = [
      AREA_TERRENO,
      AREA_CONSTRUIDA,
      m("area_externa", "Área externa (m²)"),
      m("area_manobra", "Área de manobra (m²)"),
      m("area_patio", "Área de pátio (m²)"),
      DIMENSAO,
      VAO,
      ISOLAMENTO,
      MODO_ISOL,
      POS_SOLAR,
      TOPOGRAFIA,
      PE_DIREITO,
      c("estrutura", "area_escritorio", "Área do escritório (m²)"),
      N_ANDARES,
    ];
  } else if (TIPOS_COM_TERRENO.includes(tipo)) {
    especificos = [
      AREA_TERRENO,
      AREA_CONSTRUIDA,
      DIMENSAO,
      ISOLAMENTO,
      MODO_ISOL,
      POS_SOLAR,
      POSICAO,
      TOPOGRAFIA,
      PE_DIREITO,
      N_ANDARES,
    ];
  } else if (finalidade === "comercial") {
    especificos = [
      AREA_TOTAL,
      AREA_UTIL,
      DIMENSAO,
      VAO,
      ISOLAMENTO,
      MODO_ISOL,
      POS_SOLAR,
      POSICAO,
      PE_DIREITO,
      N_ANDARES,
      N_ANDAR,
    ];
  } else {
    especificos = [
      AREA_TOTAL,
      AREA_UTIL,
      m("area_comum", "Área comum (m²)"),
      m("area_privativa", "Área privativa (m²)"),
      POS_SOLAR,
      POSICAO,
      PE_DIREITO,
      N_ANDARES,
      N_ANDAR,
    ];
  }
  return [...GERAIS, ...especificos];
}

/** Rótulo de toda chave conhecida, para exibir na ficha. */
export const ROTULO_CARACTERISTICA: Record<string, string> = Object.fromEntries(
  (["residencial", "comercial"] as const)
    .flatMap((f) =>
      (["apartamento", "casa", "galpao"] as const).flatMap((t) => caracteristicasPara(f, t)),
    )
    .map((campo) => [campo.chave, campo.rotulo]),
);
