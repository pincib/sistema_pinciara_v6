import { Inject, Injectable } from "@nestjs/common";
import type { Kysely, Transaction } from "kysely";
import type { BancoDados } from "../../../db/types.js";
import { BANCO_KYSELY } from "../../shared-kernel/banco.module.js";
import { RELOGIO_TOKEN, type Relogio } from "../../shared-kernel/relogio.js";
import {
  type LancamentoRazaoEntrada,
  type RegistroRazaoDto,
  type ResultadoVerificacaoRazao,
  registrarLancamentoRazao,
  verificarCadeiaRazao,
} from "./razao.hash.js";

@Injectable()
export class RazaoService {
  constructor(
    @Inject(BANCO_KYSELY) private readonly db: Kysely<BancoDados>,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
  ) {}

  async registrar(
    tx: Transaction<BancoDados>,
    entrada: LancamentoRazaoEntrada,
  ): Promise<RegistroRazaoDto> {
    return registrarLancamentoRazao(tx, {
      ...entrada,
      criadoEm: entrada.criadoEm ?? this.relogio.agora(),
    });
  }

  async verificarCadeia(): Promise<ResultadoVerificacaoRazao> {
    return verificarCadeiaRazao(this.db);
  }
}
