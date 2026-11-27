import { type Kysely, sql } from "kysely";

// campos usados pela importação CSV de imóveis (destinos "campos.valor_*")
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    INSERT INTO public.campos_personalizados (tipo_registro, chave, rotulo, tipo_campo)
    VALUES
      ('imovel', 'valor_venda', 'Valor de venda', 'dinheiro'),
      ('imovel', 'valor_locacao', 'Valor de locação', 'dinheiro'),
      ('imovel', 'valor_condominio', 'Valor do condomínio', 'dinheiro'),
      ('imovel', 'valor_iptu', 'Valor do IPTU', 'dinheiro')
    ON CONFLICT (tipo_registro, chave) DO NOTHING
  `.execute(db);
}

export async function down(_db: Kysely<unknown>): Promise<void> {
  // não remove: imóveis podem já ter valores gravados nesses campos
}
