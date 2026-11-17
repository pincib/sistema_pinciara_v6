import { z } from "zod";

export const ENTIDADES_ANEXO = [
  "imovel",
  "pessoa",
  "lead",
  "contrato",
  "despesa",
  "vistoria",
  "manutencao",
  "nota",
  "tabela_livre",
  "kanban_card",
  "iptu",
  "funesbom",
  "placa",
] as const;

export type EntidadeAnexo = (typeof ENTIDADES_ANEXO)[number];

export const CATEGORIAS_ANEXO = [
  "foto",
  "comprovacao_renda",
  "identidade",
  "iptu",
  "funesbom",
  "documento",
  "comprovante",
  "laudo",
  "foto_vistoria",
] as const;

export type CategoriaAnexo = (typeof CATEGORIAS_ANEXO)[number];

export const STATUS_ANEXO = ["pendente_confirmacao", "disponivel", "rejeitado"] as const;
export type StatusAnexo = (typeof STATUS_ANEXO)[number];

export const TAMANHO_MAXIMO_ANEXO_BYTES = 10 * 1024 * 1024;

export const EXTENSOES_PERMITIDAS_ANEXO = [
  ".pdf",
  ".jpg",
  ".jpeg",
  ".png",
  ".docx",
  ".xlsx",
] as const;

export const CriarSessaoAnexoSchema = z
  .object({
    entidade_tipo: z.enum(ENTIDADES_ANEXO, { error: "Entidade dona do anexo inválida" }),
    entidade_id: z.number().int().positive("ID da entidade dona inválido"),
    categoria: z.enum(CATEGORIAS_ANEXO, { error: "Categoria de anexo inválida" }),
    nome_original: z.string().trim().min(3, "Nome do arquivo obrigatório").max(255),
    mime_declarado: z.string().trim().min(3).max(160),
    tamanho_bytes: z
      .number()
      .int("Tamanho deve ser inteiro em bytes")
      .positive("Arquivo não pode ser vazio")
      .max(TAMANHO_MAXIMO_ANEXO_BYTES, "Arquivo excede o limite máximo de 10 MB"),
  })
  .superRefine((dados, ctx) => {
    const lower = dados.nome_original.toLowerCase();
    const extensaoValida = EXTENSOES_PERMITIDAS_ANEXO.some((ext) => lower.endsWith(ext));
    if (!extensaoValida) {
      ctx.addIssue({
        code: "custom",
        path: ["nome_original"],
        message: "Extensão não permitida (use PDF, JPG, JPEG, PNG, DOCX ou XLSX)",
      });
    }
  });

export type CriarSessaoAnexoInput = z.infer<typeof CriarSessaoAnexoSchema>;

export const ListarAnexosQuerySchema = z.object({
  entidade_tipo: z.enum(ENTIDADES_ANEXO),
  entidade_id: z.coerce.number().int().positive(),
});

export type ListarAnexosQueryInput = z.infer<typeof ListarAnexosQuerySchema>;
