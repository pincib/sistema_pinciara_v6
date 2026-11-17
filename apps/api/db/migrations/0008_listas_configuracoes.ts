import { type Kysely, sql } from "kysely";

const PORTAIS_INICIAIS = [
  { codigo: "zap", nome: "ZAP", ordem: 1 },
  { codigo: "viva_real", nome: "Viva Real", ordem: 2 },
  { codigo: "olx", nome: "OLX", ordem: 3 },
  { codigo: "site", nome: "Site", ordem: 4 },
  { codigo: "indicacao", nome: "Indicação", ordem: 5 },
  { codigo: "outro", nome: "Outro", ordem: 6 },
] as const;

const PISOS_INICIAIS = [
  { codigo: "porcelanato", nome: "Porcelanato", ordem: 1 },
  { codigo: "ceramica", nome: "Cerâmica", ordem: 2 },
  { codigo: "madeira", nome: "Madeira", ordem: 3 },
  { codigo: "laminado", nome: "Laminado", ordem: 4 },
  { codigo: "cimento_queimado", nome: "Cimento queimado", ordem: 5 },
  { codigo: "outro", nome: "Outro", ordem: 6 },
] as const;

const TIPOS_IMOVEL_INICIAIS = [
  { codigo: "LO", nome: "Loja", ordem: 1 },
  { codigo: "AC", nome: "Andar corporativo", ordem: 2 },
  { codigo: "TE", nome: "Terreno", ordem: 3 },
  { codigo: "CA", nome: "Casa", ordem: 4 },
  { codigo: "AP", nome: "Apartamento", ordem: 5 },
  { codigo: "FL", nome: "Flat", ordem: 6 },
  { codigo: "CO", nome: "Cobertura", ordem: 7 },
  { codigo: "GA", nome: "Galpão", ordem: 8 },
  { codigo: "SA", nome: "Sala", ordem: 9 },
  { codigo: "CH", nome: "Chácara", ordem: 10 },
  { codigo: "PR", nome: "Prédio", ordem: 11 },
  { codigo: "IL", nome: "Ilha", ordem: 12 },
] as const;

interface SeedConfigCampo {
  tipo_registro: string;
  campo: string;
  rotulo: string;
  travado_prd: boolean;
}

const CAMPOS_CADASTROS_INICIAIS: SeedConfigCampo[] = [
  // Pessoa
  { tipo_registro: "pessoa", campo: "tipo_pessoa", rotulo: "Tipo (PF/PJ)", travado_prd: true },
  {
    tipo_registro: "pessoa",
    campo: "nome",
    rotulo: "Nome completo / Razão social",
    travado_prd: true,
  },
  { tipo_registro: "pessoa", campo: "cpf_cnpj", rotulo: "CPF ou CNPJ", travado_prd: true },
  {
    tipo_registro: "pessoa",
    campo: "contato",
    rotulo: "Ao menos um contato válido",
    travado_prd: true,
  },
  { tipo_registro: "pessoa", campo: "endereco", rotulo: "Endereço", travado_prd: false },
  { tipo_registro: "pessoa", campo: "emails_extras", rotulo: "E-mails extras", travado_prd: false },
  {
    tipo_registro: "pessoa",
    campo: "nascimento",
    rotulo: "Data de nascimento",
    travado_prd: false,
  },
  { tipo_registro: "pessoa", campo: "rg", rotulo: "RG", travado_prd: false },
  { tipo_registro: "pessoa", campo: "profissao", rotulo: "Profissão", travado_prd: false },
  { tipo_registro: "pessoa", campo: "observacoes", rotulo: "Observações", travado_prd: false },
  // Proprietário (papel)
  { tipo_registro: "proprietario", campo: "nome", rotulo: "Nome", travado_prd: true },
  { tipo_registro: "proprietario", campo: "contato", rotulo: "Contato", travado_prd: true },
  { tipo_registro: "proprietario", campo: "pix_chave", rotulo: "Chave Pix", travado_prd: false },
  {
    tipo_registro: "proprietario",
    campo: "dados_bancarios",
    rotulo: "Banco, agência e conta",
    travado_prd: false,
  },
  {
    tipo_registro: "proprietario",
    campo: "dia_repasse",
    rotulo: "Dia do repasse",
    travado_prd: false,
  },
  // Inquilino (papel)
  { tipo_registro: "inquilino", campo: "nome", rotulo: "Nome", travado_prd: true },
  { tipo_registro: "inquilino", campo: "contato", rotulo: "Contato", travado_prd: true },
  {
    tipo_registro: "inquilino",
    campo: "portal_origem_id",
    rotulo: "Portal de origem",
    travado_prd: true,
  },
  {
    tipo_registro: "inquilino",
    campo: "imovel_referencia_id",
    rotulo: "Imóvel de referência",
    travado_prd: true,
  },
  { tipo_registro: "inquilino", campo: "profissao", rotulo: "Profissão", travado_prd: false },
  {
    tipo_registro: "inquilino",
    campo: "renda_centavos",
    rotulo: "Renda mensal",
    travado_prd: false,
  },
  {
    tipo_registro: "inquilino",
    campo: "garantia_observacao",
    rotulo: "Observação da garantia",
    travado_prd: false,
  },
  // Edifício
  { tipo_registro: "edificio", campo: "nome", rotulo: "Nome do edifício", travado_prd: true },
  { tipo_registro: "edificio", campo: "endereco", rotulo: "Endereço", travado_prd: true },
  {
    tipo_registro: "edificio",
    campo: "administradora",
    rotulo: "Administradora",
    travado_prd: false,
  },
  { tipo_registro: "edificio", campo: "observacoes", rotulo: "Observações", travado_prd: false },
  // Imóvel
  { tipo_registro: "imovel", campo: "tipo_imovel", rotulo: "Tipo do imóvel", travado_prd: true },
  { tipo_registro: "imovel", campo: "logradouro", rotulo: "Logradouro", travado_prd: true },
  { tipo_registro: "imovel", campo: "numero", rotulo: "Número", travado_prd: true },
  { tipo_registro: "imovel", campo: "cidade", rotulo: "Cidade", travado_prd: true },
  { tipo_registro: "imovel", campo: "estado", rotulo: "Estado", travado_prd: true },
  { tipo_registro: "imovel", campo: "cep", rotulo: "CEP", travado_prd: true },
  { tipo_registro: "imovel", campo: "pretensao", rotulo: "Pretensão", travado_prd: true },
  { tipo_registro: "imovel", campo: "finalidade", rotulo: "Finalidade", travado_prd: true },
  { tipo_registro: "imovel", campo: "locado", rotulo: "Locado", travado_prd: true },
  { tipo_registro: "imovel", campo: "local_chaves", rotulo: "Local das chaves", travado_prd: true },
  { tipo_registro: "imovel", campo: "edificio_id", rotulo: "Edifício", travado_prd: false },
  { tipo_registro: "imovel", campo: "complemento", rotulo: "Complemento", travado_prd: false },
  { tipo_registro: "imovel", campo: "bairro", rotulo: "Bairro", travado_prd: false },
  { tipo_registro: "imovel", campo: "observacoes", rotulo: "Observações", travado_prd: false },
  { tipo_registro: "imovel", campo: "iptu", rotulo: "Inscrição IPTU", travado_prd: false },
  { tipo_registro: "imovel", campo: "funesbom", rotulo: "FUNESBOM", travado_prd: false },
  {
    tipo_registro: "imovel",
    campo: "detalhes",
    rotulo: "Detalhes estruturais",
    travado_prd: false,
  },
  {
    tipo_registro: "imovel",
    campo: "condicoes_comerciais",
    rotulo: "Condições comerciais",
    travado_prd: false,
  },
  // Placa
  { tipo_registro: "placa", campo: "altura_cm", rotulo: "Altura (cm)", travado_prd: true },
  {
    tipo_registro: "placa",
    campo: "comprimento_cm",
    rotulo: "Comprimento (cm)",
    travado_prd: true,
  },
  { tipo_registro: "placa", campo: "material", rotulo: "Material", travado_prd: true },
  { tipo_registro: "placa", campo: "pretensao", rotulo: "Pretensão", travado_prd: true },
  { tipo_registro: "placa", campo: "datas", rotulo: "Datas de ciclo", travado_prd: false },
  { tipo_registro: "placa", campo: "responsavel", rotulo: "Responsável", travado_prd: false },
  { tipo_registro: "placa", campo: "observacoes", rotulo: "Observações", travado_prd: false },
  // Lead
  { tipo_registro: "lead", campo: "nome", rotulo: "Nome", travado_prd: true },
  { tipo_registro: "lead", campo: "contato", rotulo: "Contato válido", travado_prd: true },
  { tipo_registro: "lead", campo: "portal_origem_id", rotulo: "Portal", travado_prd: true },
  { tipo_registro: "lead", campo: "corretor_id", rotulo: "Corretor", travado_prd: true },
  { tipo_registro: "lead", campo: "preferencias", rotulo: "Preferências", travado_prd: false },
  { tipo_registro: "lead", campo: "orcamento", rotulo: "Orçamento", travado_prd: false },
  // Contrato
  { tipo_registro: "contrato", campo: "vigencia", rotulo: "Vigência", travado_prd: true },
  {
    tipo_registro: "contrato",
    campo: "dia_vencimento",
    rotulo: "Dia de vencimento",
    travado_prd: true,
  },
  {
    tipo_registro: "contrato",
    campo: "valor_aluguel_centavos",
    rotulo: "Valor do aluguel",
    travado_prd: true,
  },
  {
    tipo_registro: "contrato",
    campo: "taxa_adm_pb",
    rotulo: "Taxa de administração",
    travado_prd: true,
  },
  {
    tipo_registro: "contrato",
    campo: "indice_reajuste",
    rotulo: "Índice de reajuste",
    travado_prd: true,
  },
  { tipo_registro: "contrato", campo: "garantia", rotulo: "Garantia", travado_prd: false },
  { tipo_registro: "contrato", campo: "observacoes", rotulo: "Observações", travado_prd: false },
  // Despesa
  { tipo_registro: "despesa", campo: "categoria", rotulo: "Categoria", travado_prd: true },
  { tipo_registro: "despesa", campo: "valor_centavos", rotulo: "Valor", travado_prd: true },
  { tipo_registro: "despesa", campo: "vencimento", rotulo: "Vencimento", travado_prd: true },
  { tipo_registro: "despesa", campo: "favorecido", rotulo: "Favorecido", travado_prd: true },
  { tipo_registro: "despesa", campo: "recorrencia", rotulo: "Recorrência", travado_prd: false },
  // Vistoria
  { tipo_registro: "vistoria", campo: "tipo", rotulo: "Tipo", travado_prd: true },
  { tipo_registro: "vistoria", campo: "data_vistoria", rotulo: "Data", travado_prd: true },
  { tipo_registro: "vistoria", campo: "observacoes", rotulo: "Observações", travado_prd: false },
  // Manutenção
  { tipo_registro: "manutencao", campo: "descricao", rotulo: "Descrição", travado_prd: true },
  { tipo_registro: "manutencao", campo: "prioridade", rotulo: "Prioridade", travado_prd: true },
  { tipo_registro: "manutencao", campo: "status", rotulo: "Status", travado_prd: true },
  { tipo_registro: "manutencao", campo: "fornecedor_id", rotulo: "Fornecedor", travado_prd: false },
  {
    tipo_registro: "manutencao",
    campo: "orcamento_centavos",
    rotulo: "Orçamento",
    travado_prd: false,
  },
  // Seguro
  { tipo_registro: "seguro", campo: "seguradora", rotulo: "Seguradora", travado_prd: true },
  { tipo_registro: "seguro", campo: "apolice", rotulo: "Apólice", travado_prd: true },
  { tipo_registro: "seguro", campo: "vigencia", rotulo: "Vigência", travado_prd: true },
  {
    tipo_registro: "seguro",
    campo: "contrato_id",
    rotulo: "Contrato vinculado",
    travado_prd: false,
  },
  // Tributo
  { tipo_registro: "tributo", campo: "tipo", rotulo: "Tipo (IPTU/FUNESBOM)", travado_prd: true },
  { tipo_registro: "tributo", campo: "competencia", rotulo: "Competência", travado_prd: true },
  { tipo_registro: "tributo", campo: "valor_centavos", rotulo: "Valor", travado_prd: true },
  // Troca de titularidade
  {
    tipo_registro: "troca_titularidade",
    campo: "concessionaria",
    rotulo: "Concessionária",
    travado_prd: true,
  },
  {
    tipo_registro: "troca_titularidade",
    campo: "protocolo",
    rotulo: "Protocolo",
    travado_prd: true,
  },
];

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.listas_sistema (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      lista text NOT NULL CHECK (lista IN ('portais_origem', 'tipos_piso', 'tipos_imovel')),
      codigo text,
      nome text NOT NULL CHECK (length(trim(nome)) >= 2),
      ativo boolean NOT NULL DEFAULT true,
      ordem integer NOT NULL DEFAULT 0,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE UNIQUE INDEX uq_listas_sistema_lista_nome
    ON public.listas_sistema (lista, lower(trim(nome)))
  `.execute(db);

  await sql`
    CREATE UNIQUE INDEX uq_listas_sistema_lista_codigo
    ON public.listas_sistema (lista, codigo)
    WHERE codigo IS NOT NULL
  `.execute(db);

  for (const item of PORTAIS_INICIAIS) {
    await sql`
      INSERT INTO public.listas_sistema (lista, codigo, nome, ativo, ordem)
      VALUES ('portais_origem', ${item.codigo}, ${item.nome}, true, ${item.ordem})
    `.execute(db);
  }

  for (const item of PISOS_INICIAIS) {
    await sql`
      INSERT INTO public.listas_sistema (lista, codigo, nome, ativo, ordem)
      VALUES ('tipos_piso', ${item.codigo}, ${item.nome}, true, ${item.ordem})
    `.execute(db);
  }

  for (const item of TIPOS_IMOVEL_INICIAIS) {
    await sql`
      INSERT INTO public.listas_sistema (lista, codigo, nome, ativo, ordem)
      VALUES ('tipos_imovel', ${item.codigo}, ${item.nome}, true, ${item.ordem})
    `.execute(db);
  }

  await sql`
    CREATE TABLE public.configuracoes_cadastros (
      tipo_registro text NOT NULL CHECK (
        tipo_registro IN (
          'pessoa',
          'proprietario',
          'inquilino',
          'edificio',
          'imovel',
          'placa',
          'lead',
          'contrato',
          'despesa',
          'vistoria',
          'manutencao',
          'seguro',
          'tributo',
          'troca_titularidade'
        )
      ),
      campo text NOT NULL CHECK (length(trim(campo)) > 0),
      rotulo text NOT NULL CHECK (length(trim(rotulo)) > 0),
      ativo boolean NOT NULL DEFAULT true,
      obrigatorio boolean NOT NULL DEFAULT false,
      travado_prd boolean NOT NULL DEFAULT false,
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (tipo_registro, campo),
      CONSTRAINT chk_config_cadastros_prd CHECK (
        NOT travado_prd OR (ativo = true AND obrigatorio = true)
      ),
      CONSTRAINT chk_config_cadastros_ativo_obrigatorio CHECK (
        ativo = true OR obrigatorio = false
      )
    )
  `.execute(db);

  for (const item of CAMPOS_CADASTROS_INICIAIS) {
    await sql`
      INSERT INTO public.configuracoes_cadastros (
        tipo_registro,
        campo,
        rotulo,
        ativo,
        obrigatorio,
        travado_prd
      )
      VALUES (
        ${item.tipo_registro},
        ${item.campo},
        ${item.rotulo},
        true,
        ${item.travado_prd},
        ${item.travado_prd}
      )
    `.execute(db);
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.configuracoes_cadastros`.execute(db);
  await sql`DROP TABLE IF EXISTS public.listas_sistema`.execute(db);
}
