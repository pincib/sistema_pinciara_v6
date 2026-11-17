import { Global, Module } from "@nestjs/common";

export interface Relogio {
  agora(): Date;
}

export const RELOGIO_TOKEN = Symbol("RELOGIO_TOKEN");

export const relogioSistema: Relogio = {
  agora: () => new Date(),
};

@Global()
@Module({
  providers: [{ provide: RELOGIO_TOKEN, useValue: relogioSistema }],
  exports: [RELOGIO_TOKEN],
})
export class RelogioModule {}
