import { Global, Inject, Module, type OnModuleDestroy, Optional } from "@nestjs/common";
import type { Kysely } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { criarBanco, fecharPool } from "./banco.js";

export const BANCO_KYSELY = Symbol("BANCO_KYSELY");
const BANCO_CRIADO_INTERNAMENTE = Symbol("BANCO_CRIADO_INTERNAMENTE");

@Global()
@Module({
  providers: [
    {
      provide: BANCO_CRIADO_INTERNAMENTE,
      useFactory: (): { db: Kysely<BancoDados> | null; proprio: boolean } => {
        const url = process.env.DATABASE_URL?.trim();
        if (!url) {
          return { db: null, proprio: false };
        }
        return { db: criarBanco(url).db, proprio: true };
      },
    },
    {
      provide: BANCO_KYSELY,
      inject: [BANCO_CRIADO_INTERNAMENTE],
      useFactory: (wrapper: { db: Kysely<BancoDados> | null }): Kysely<BancoDados> | null =>
        wrapper.db,
    },
  ],
  exports: [BANCO_KYSELY],
})
export class BancoModule implements OnModuleDestroy {
  constructor(
    @Optional()
    @Inject(BANCO_CRIADO_INTERNAMENTE)
    private readonly wrapper?: { db: Kysely<BancoDados> | null; proprio: boolean },
  ) {}

  async onModuleDestroy(): Promise<void> {
    if (this.wrapper?.proprio && this.wrapper.db) {
      await fecharPool(this.wrapper.db);
    }
  }
}
