import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.edificios (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      codigo text NOT NULL UNIQUE,
      nome text NOT NULL CHECK (length(trim(nome)) >= 2),
      endereco text NOT NULL CHECK (length(trim(endereco)) >= 3),
      administradora text,
      observacoes text,
      versao integer NOT NULL DEFAULT 1,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      deletado_em timestamptz
    )
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_edificios_versao
    BEFORE UPDATE ON public.edificios
    FOR EACH ROW EXECUTE FUNCTION public.fn_atualiza_versao()
  `.execute(db);

  await sql`
    CREATE TABLE public.imoveis (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      codigo text NOT NULL UNIQUE,
      tipo_imovel text NOT NULL CHECK (
        tipo_imovel IN (
          'loja',
          'andar_corporativo',
          'terreno',
          'casa',
          'apartamento',
          'flat',
          'cobertura',
          'galpao',
          'sala',
          'chacara',
          'predio',
          'ilha'
        )
      ),
      edificio_id integer REFERENCES public.edificios(id) ON DELETE RESTRICT,
      logradouro text NOT NULL CHECK (length(trim(logradouro)) > 0),
      numero text NOT NULL CHECK (length(trim(numero)) > 0),
      complemento text,
      bairro text,
      cidade text NOT NULL CHECK (length(trim(cidade)) > 0),
      estado char(2) NOT NULL CHECK (estado ~ '^[A-Z]{2}$'),
      cep text NOT NULL CHECK (cep ~ '^[0-9]{8}$'),
      pretensao text NOT NULL CHECK (pretensao IN ('venda', 'locacao', 'ambos')),
      finalidade text NOT NULL CHECK (finalidade IN ('comercial', 'residencial', 'ambos')),
      locado boolean NOT NULL DEFAULT false,
      local_chaves text NOT NULL CHECK (length(trim(local_chaves)) > 0),
      iptu_inscricao text,
      funesbom_inscricao text,
      observacoes text,
      condicoes_comerciais text,
      pendente boolean NOT NULL DEFAULT false,
      campos jsonb NOT NULL DEFAULT '{}'::jsonb,
      versao integer NOT NULL DEFAULT 1,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      deletado_em timestamptz
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_imoveis_edificio_id ON public.imoveis (edificio_id)
  `.execute(db);

  await sql`
    CREATE INDEX idx_imoveis_filtros ON public.imoveis (tipo_imovel, pretensao, locado, deletado_em)
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_imoveis_versao
    BEFORE UPDATE ON public.imoveis
    FOR EACH ROW EXECUTE FUNCTION public.fn_atualiza_versao()
  `.execute(db);

  await sql`
    CREATE TABLE public.imovel_detalhes (
      imovel_id integer PRIMARY KEY REFERENCES public.imoveis(id) ON DELETE CASCADE,
      metragem_m2 numeric(10, 2) CHECK (metragem_m2 IS NULL OR metragem_m2 >= 0),
      salas integer CHECK (salas IS NULL OR salas >= 0),
      quartos integer CHECK (quartos IS NULL OR quartos >= 0),
      banheiros integer CHECK (banheiros IS NULL OR banheiros >= 0),
      lavabos integer CHECK (lavabos IS NULL OR lavabos >= 0),
      vagas_cobertas integer NOT NULL DEFAULT 0 CHECK (vagas_cobertas >= 0),
      vagas_descobertas integer NOT NULL DEFAULT 0 CHECK (vagas_descobertas >= 0),
      infraestrutura jsonb NOT NULL DEFAULT '{}'::jsonb,
      servicos jsonb NOT NULL DEFAULT '{}'::jsonb,
      lazer jsonb NOT NULL DEFAULT '{}'::jsonb,
      social jsonb NOT NULL DEFAULT '{}'::jsonb,
      intima jsonb NOT NULL DEFAULT '{}'::jsonb
    )
  `.execute(db);

  await sql`
    CREATE TABLE public.imovel_pisos (
      imovel_id integer NOT NULL REFERENCES public.imoveis(id) ON DELETE CASCADE,
      tipo_piso_id integer NOT NULL REFERENCES public.listas_sistema(id) ON DELETE RESTRICT,
      PRIMARY KEY (imovel_id, tipo_piso_id)
    )
  `.execute(db);

  await sql`
    CREATE TABLE public.imoveis_codigos_historico (
      codigo text PRIMARY KEY,
      imovel_id integer NOT NULL REFERENCES public.imoveis(id) ON DELETE CASCADE,
      substituido_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_imoveis_codigos_hist_imovel
    ON public.imoveis_codigos_historico (imovel_id)
  `.execute(db);

  await sql`
    ALTER TABLE public.pessoa_inquilino
    ADD CONSTRAINT fk_pessoa_inquilino_imovel
    FOREIGN KEY (imovel_referencia_id) REFERENCES public.imoveis(id) ON DELETE RESTRICT
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE public.pessoa_inquilino DROP CONSTRAINT IF EXISTS fk_pessoa_inquilino_imovel`.execute(
    db,
  );
  await sql`DROP TABLE IF EXISTS public.imoveis_codigos_historico`.execute(db);
  await sql`DROP TABLE IF EXISTS public.imovel_pisos`.execute(db);
  await sql`DROP TABLE IF EXISTS public.imovel_detalhes`.execute(db);
  await sql`DROP TABLE IF EXISTS public.imoveis`.execute(db);
  await sql`DROP TABLE IF EXISTS public.edificios`.execute(db);
}
