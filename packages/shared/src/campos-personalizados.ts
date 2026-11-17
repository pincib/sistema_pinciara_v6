import { z } from "zod";
import { ehDataIsoValida } from "./datas.js";
import { DominioErro } from "./erros.js";

export const TIPOS_REGISTRO_CAMPO = [
  "imovel",
  "pessoa",
  "lead",
  "contrato",
  "tabela_livre",
] as const;

export type TipoRegistroCampo = (typeof TIPOS_REGISTRO_CAMPO)[number];

export const TIPOS_CAMPO_PERSONALIZADO = [
  "texto",
  "numero_inteiro",
  "dinheiro",
  "percentual",
  "data",
  "selecao",
  "booleano",
  "arquivo",
] as const;

export type TipoCampoPersonalizado = (typeof TIPOS_CAMPO_PERSONALIZADO)[number];

export interface DefinicaoCampoPersonalizado {
  id: number;
  tipo_registro: TipoRegistroCampo;
  chave: string;
  rotulo: string;
  tipo_campo: TipoCampoPersonalizado;
  opcoes: readonly string[] | null;
  obrigatorio: boolean;
  ativo: boolean;
}

const REGEX_CHAVE_CAMPO = /^[a-z][a-z0-9_]{1,59}$/;

function normalizarOpcoesUnicas(opcoes: readonly string[]): string[] {
  const unicas: string[] = [];
  const vistas = new Set<string>();
  for (const item of opcoes) {
    const limpo = item.trim();
    if (limpo.length > 0 && !vistas.has(limpo)) {
      vistas.add(limpo);
      unicas.push(limpo);
    }
  }
  return unicas;
}

export const CriarCampoPersonalizadoSchema = z
  .object({
    tipo_registro: z.enum(TIPOS_REGISTRO_CAMPO, { error: "Tipo de registro inválido" }),
    chave: z
      .string()
      .trim()
      .regex(REGEX_CHAVE_CAMPO, "Chave deve usar minúsculas, números e _ (iniciando por letra)"),
    rotulo: z.string().trim().min(2, "Rótulo deve ter ao menos 2 caracteres").max(120),
    tipo_campo: z.enum(TIPOS_CAMPO_PERSONALIZADO, { error: "Tipo de campo inválido" }),
    opcoes: z.array(z.string().trim().min(1)).nullable().optional(),
    obrigatorio: z.boolean().default(false),
  })
  .superRefine((dados, ctx) => {
    if (dados.tipo_campo === "selecao") {
      const unicas = normalizarOpcoesUnicas(dados.opcoes ?? []);
      if (unicas.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["opcoes"],
          message: "Campos do tipo seleção exigem ao menos uma opção",
        });
      }
    }
  })
  .transform((dados) => ({
    ...dados,
    opcoes:
      dados.tipo_campo === "selecao" ? normalizarOpcoesUnicas(dados.opcoes ?? []) : (null as null),
  }));

export type CriarCampoPersonalizadoInput = z.infer<typeof CriarCampoPersonalizadoSchema>;

export const AtualizarCampoPersonalizadoSchema = z
  .object({
    rotulo: z.string().trim().min(2, "Rótulo deve ter ao menos 2 caracteres").max(120).optional(),
    tipo_campo: z.enum(TIPOS_CAMPO_PERSONALIZADO, { error: "Tipo de campo inválido" }).optional(),
    opcoes: z.array(z.string().trim().min(1)).nullable().optional(),
    obrigatorio: z.boolean().optional(),
    ativo: z.boolean().optional(),
  })
  .refine(
    (dados) =>
      dados.rotulo !== undefined ||
      dados.tipo_campo !== undefined ||
      dados.opcoes !== undefined ||
      dados.obrigatorio !== undefined ||
      dados.ativo !== undefined,
    { message: "Informe ao menos um campo para atualizar" },
  );

export type AtualizarCampoPersonalizadoInput = z.infer<typeof AtualizarCampoPersonalizadoSchema>;

export const FiltroCamposPersonalizadosSchema = z.object({
  tipo: z.enum(TIPOS_REGISTRO_CAMPO).optional(),
  apenasAtivos: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

export type FiltroCamposPersonalizadosInput = z.infer<typeof FiltroCamposPersonalizadosSchema>;

export function construirSchemaValorCampo(definicao: DefinicaoCampoPersonalizado): z.ZodTypeAny {
  switch (definicao.tipo_campo) {
    case "texto": {
      const base = z.string({ error: "Texto inválido" }).trim().max(2000);
      return definicao.obrigatorio ? base.min(1, "Campo obrigatório") : base;
    }
    case "numero_inteiro":
      return z.number({ error: "Deve ser número inteiro" }).int("Deve ser número inteiro");
    case "dinheiro":
      return z
        .string({ error: "Dinheiro deve ser string de centavos" })
        .regex(/^-?\d+$/, "Dinheiro deve ser string decimal de centavos");
    case "percentual":
      return z
        .number({ error: "Percentual deve ser inteiro em pontos-base" })
        .int("Percentual deve ser inteiro em pontos-base")
        .min(0, "Percentual não pode ser negativo")
        .max(1_000_000, "Percentual fora do limite");
    case "data":
      return z
        .string({ error: "Data deve estar no formato YYYY-MM-DD" })
        .refine(ehDataIsoValida, "Data inválida no calendário (use YYYY-MM-DD)");
    case "selecao": {
      const opcoes = definicao.opcoes ?? [];
      return z
        .string({ error: "Selecione uma opção válida" })
        .refine((valor) => opcoes.includes(valor), "Opção não permitida para este campo");
    }
    case "booleano":
      return z.boolean({ error: "Valor deve ser booleano" });
    case "arquivo":
      return z.number({ error: "ID de anexo inválido" }).int().positive("ID de anexo inválido");
  }
}

export function valorCompativelComTipoCampo(
  tipo: TipoCampoPersonalizado,
  valor: unknown,
  opcoes: readonly string[] | null,
): boolean {
  if (valor === null || valor === undefined) {
    return true;
  }
  const schema = construirSchemaValorCampo({
    id: 0,
    tipo_registro: "imovel",
    chave: "migracao",
    rotulo: "migracao",
    tipo_campo: tipo,
    opcoes,
    obrigatorio: false,
    ativo: true,
  });
  return schema.safeParse(valor).success;
}

/**
 * Valida os valores de `campos jsonb` conforme as definições do tipo de registro.
 * Campos desativados não exigem obrigatoriedade e preservam valores já gravados.
 */
export function validarValoresCamposPersonalizados(
  definicoes: readonly DefinicaoCampoPersonalizado[],
  valoresEntrada: Record<string, unknown>,
  valoresExistentes: Record<string, unknown> = {},
): Record<string, unknown> {
  const porChave = new Map<string, DefinicaoCampoPersonalizado>();
  for (const def of definicoes) {
    porChave.set(def.chave, def);
  }

  const errosCampos: Record<string, string> = {};
  const resultado: Record<string, unknown> = {};

  for (const [chave, valor] of Object.entries(valoresExistentes)) {
    const def = porChave.get(chave);
    if (def && !def.ativo) {
      resultado[chave] = valor;
    } else if (def) {
      resultado[chave] = valor;
    }
  }

  for (const [chave, valor] of Object.entries(valoresEntrada)) {
    const def = porChave.get(chave);
    if (!def) {
      errosCampos[chave] = "Campo personalizado desconhecido";
      continue;
    }
    if (!def.ativo) {
      continue;
    }
    if (valor === null || valor === undefined) {
      delete resultado[chave];
      continue;
    }
    const validacao = construirSchemaValorCampo(def).safeParse(valor);
    if (!validacao.success) {
      errosCampos[chave] = validacao.error.issues[0]?.message ?? "Valor inválido";
      continue;
    }
    resultado[chave] = validacao.data;
  }

  for (const def of definicoes) {
    if (!def.ativo || !def.obrigatorio) {
      continue;
    }
    if (errosCampos[def.chave]) {
      continue;
    }
    const atual = resultado[def.chave];
    if (atual === undefined || atual === null || (def.tipo_campo === "texto" && atual === "")) {
      errosCampos[def.chave] = `Campo obrigatório: ${def.rotulo}`;
    }
  }

  if (Object.keys(errosCampos).length > 0) {
    throw new DominioErro("VALIDACAO", "Campos personalizados inválidos", { campos: errosCampos });
  }

  return resultado;
}
