import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  Optional,
  RequestMethod,
  SetMetadata,
  type Type,
} from "@nestjs/common";
import { METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants.js";
import { MetadataScanner, ModulesContainer, Reflector } from "@nestjs/core";
import { DominioErro } from "@pinciara/shared";
import type { Kysely } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";
import { type AtorAuditoria, AuditoriaService } from "./auditoria/auditoria.service.js";

export type Perfil = "gestor" | "financeiro" | "administrativo" | "comercial";
export type AcaoPermissao = "ler" | "escrever" | "gerenciar";

export type DeclaracaoPermissao =
  | { tipo: "publica" }
  | { tipo: "sessao" }
  | { tipo: "gestor" }
  | { tipo: "cron" }
  | { tipo: "modulo"; modulo: string; acao: AcaoPermissao };

export interface RotaDeclarada {
  metodo: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  caminho: string;
  publica?: boolean;
  modulo?: string;
  acao?: AcaoPermissao;
  somenteGestor?: boolean;
  somenteSessao?: boolean;
  somenteCron?: boolean;
}

export interface ModuleManifest {
  nome: string;
  dependeDe: string[];
  permissoes: { acao: AcaoPermissao; padrao: Record<Perfil, boolean> }[];
  rotas: RotaDeclarada[];
  eventosPublica?: string[];
  eventosConsome?: string[];
}

export const CHAVE_MODULO_ROTA = "pinciara:modulo";
export const CHAVE_PERMISSAO_ROTA = "pinciara:permissao";
export const CHAVE_SENHA_TEMPORARIA = "pinciara:permite_senha_temporaria";
export const CHAVE_SOMENTE_GESTOR = "pinciara:somente_gestor";

export const Modulo = (nome: string): ClassDecorator & MethodDecorator =>
  SetMetadata(CHAVE_MODULO_ROTA, nome) as ClassDecorator & MethodDecorator;

export const Permite = (modulo: string, acao: AcaoPermissao): MethodDecorator =>
  SetMetadata(CHAVE_PERMISSAO_ROTA, {
    tipo: "modulo",
    modulo,
    acao,
  } satisfies DeclaracaoPermissao);

export const RotaPublica = (): MethodDecorator =>
  SetMetadata(CHAVE_PERMISSAO_ROTA, { tipo: "publica" } satisfies DeclaracaoPermissao);

export const SomenteSessao = (): MethodDecorator =>
  SetMetadata(CHAVE_PERMISSAO_ROTA, { tipo: "sessao" } satisfies DeclaracaoPermissao);

export const SomenteGestor = (): MethodDecorator =>
  SetMetadata(CHAVE_PERMISSAO_ROTA, { tipo: "gestor" } satisfies DeclaracaoPermissao);

export const SomenteCron = (): MethodDecorator =>
  SetMetadata(CHAVE_PERMISSAO_ROTA, { tipo: "cron" } satisfies DeclaracaoPermissao);

export const PermiteComSenhaTemporaria = (): MethodDecorator =>
  SetMetadata(CHAVE_SENHA_TEMPORARIA, true);

export const RestritoAGestor = (): ClassDecorator & MethodDecorator =>
  SetMetadata(CHAVE_SOMENTE_GESTOR, true) as ClassDecorator & MethodDecorator;

export interface EstadoModulo {
  nome: string;
  ativo: boolean;
  dependeDe: string[];
  ativadoEm: Date | null;
  desativadoEm: Date | null;
}

const TTL_CACHE_MODULOS_MS = 15_000;

@Injectable()
export class ModulosRegistryService {
  private readonly manifestos = new Map<string, ModuleManifest>();
  private readonly cacheAtivo = new Map<string, { ativo: boolean; expiraEm: number }>();

  constructor(
    @Optional() @Inject(BANCO_KYSELY) private readonly db?: Kysely<BancoDados> | null,
    @Optional() @Inject(AuditoriaService) private readonly auditoria?: AuditoriaService,
  ) {}

  invalidarCache(): void {
    this.cacheAtivo.clear();
  }

  registrarManifestos(lista: readonly ModuleManifest[]): void {
    for (const manifesto of lista) {
      this.manifestos.set(manifesto.nome, manifesto);
    }
  }

  obterManifestos(): ModuleManifest[] {
    return [...this.manifestos.values()];
  }

  private exigirBanco(): Kysely<BancoDados> {
    if (!this.db) {
      throw new Error("Banco de dados indisponível em ModulosRegistryService");
    }
    return this.db;
  }

  async sincronizarNoBanco(): Promise<void> {
    const db = this.exigirBanco();
    const agora = new Date();
    for (const manifesto of this.manifestos.values()) {
      await db
        .insertInto("modulos_ativos")
        .values({
          nome: manifesto.nome,
          ativo: true,
          ativado_em: agora,
          desativado_em: null,
        })
        .onConflict((oc) => oc.column("nome").doNothing())
        .execute();
    }
  }

  async estaAtivo(nome: string): Promise<boolean> {
    const manifesto = this.manifestos.get(nome);
    if (!manifesto) {
      return false;
    }
    if (!this.db) {
      return true;
    }
    const usarCache = process.env.NODE_ENV !== "test";
    const agora = Date.now();
    const emCache = usarCache ? this.cacheAtivo.get(nome) : undefined;
    if (emCache && emCache.expiraEm > agora) {
      return emCache.ativo;
    }
    const registro = await this.db
      .selectFrom("modulos_ativos")
      .select("ativo")
      .where("nome", "=", nome)
      .executeTakeFirst();
    const ativo = registro ? registro.ativo : true;
    if (usarCache) {
      this.cacheAtivo.set(nome, { ativo, expiraEm: agora + TTL_CACHE_MODULOS_MS });
    }
    return ativo;
  }

  async listar(): Promise<EstadoModulo[]> {
    const db = this.exigirBanco();
    const linhas = await db.selectFrom("modulos_ativos").selectAll().execute();
    const mapaLinhas = new Map(linhas.map((l) => [l.nome, l]));

    return [...this.manifestos.values()].map((m) => {
      const linha = mapaLinhas.get(m.nome);
      return {
        nome: m.nome,
        ativo: linha ? linha.ativo : true,
        dependeDe: m.dependeDe,
        ativadoEm: linha?.ativado_em ?? null,
        desativadoEm: linha?.desativado_em ?? null,
      };
    });
  }

  async ativar(nome: string, ator: AtorAuditoria = {}): Promise<void> {
    const manifesto = this.manifestos.get(nome);
    if (!manifesto) {
      throw new DominioErro("NAO_ENCONTRADO", `Módulo não encontrado: ${nome}`);
    }

    const db = this.exigirBanco();
    const agora = new Date();
    await db.transaction().execute(async (tx) => {
      const estados = await tx.selectFrom("modulos_ativos").select(["nome", "ativo"]).execute();
      const mapa = new Map(estados.map((e) => [e.nome, e.ativo]));
      const estaAtivoNoMapa = (n: string) => (n === "nucleo" ? true : (mapa.get(n) ?? true));

      const inativas = manifesto.dependeDe.filter((dep) => !estaAtivoNoMapa(dep));
      if (inativas.length > 0) {
        throw new DominioErro(
          "DEPENDENCIA",
          `Não é possível ativar "${nome}" com dependências desligadas: ${inativas.join(", ")}`,
          { detalhes: { dependenciasInativas: inativas } },
        );
      }

      const antesAtivo = estaAtivoNoMapa(nome);
      await tx
        .insertInto("modulos_ativos")
        .values({
          nome,
          ativo: true,
          ativado_em: agora,
          desativado_em: null,
        })
        .onConflict((oc) =>
          oc.column("nome").doUpdateSet({
            ativo: true,
            ativado_em: agora,
            desativado_em: null,
          }),
        )
        .execute();

      if (this.auditoria) {
        await this.auditoria.registrar(tx, {
          usuarioId: ator.usuarioId ?? null,
          ip: ator.ip ?? null,
          acao: "alterar",
          entidade: "modulo",
          entidadeId: nome,
          antes: { ativo: antesAtivo },
          depois: { ativo: true },
        });
      }
    });
    this.invalidarCache();
  }

  async desativar(nome: string, ator: AtorAuditoria = {}): Promise<void> {
    const manifesto = this.manifestos.get(nome);
    if (!manifesto) {
      throw new DominioErro("NAO_ENCONTRADO", `Módulo não encontrado: ${nome}`);
    }
    if (nome === "nucleo") {
      throw new DominioErro("REGRA_NEGOCIO", "O módulo nucleo não pode ser desligado");
    }

    const db = this.exigirBanco();
    const agora = new Date();
    await db.transaction().execute(async (tx) => {
      const estados = await tx.selectFrom("modulos_ativos").select(["nome", "ativo"]).execute();
      const mapa = new Map(estados.map((e) => [e.nome, e.ativo]));
      const estaAtivoNoMapa = (n: string) => (n === "nucleo" ? true : (mapa.get(n) ?? true));

      const dependentesAtivos: string[] = [];
      for (const outro of this.manifestos.values()) {
        if (outro.nome !== nome && outro.dependeDe.includes(nome) && estaAtivoNoMapa(outro.nome)) {
          dependentesAtivos.push(outro.nome);
        }
      }

      if (dependentesAtivos.length > 0) {
        throw new DominioErro(
          "DEPENDENCIA",
          `Não é possível desligar "${nome}": dependentes ativos (${dependentesAtivos.join(", ")})`,
          { detalhes: { dependentes: dependentesAtivos } },
        );
      }

      const antesAtivo = estaAtivoNoMapa(nome);
      await tx
        .insertInto("modulos_ativos")
        .values({
          nome,
          ativo: false,
          ativado_em: null,
          desativado_em: agora,
        })
        .onConflict((oc) =>
          oc.column("nome").doUpdateSet({
            ativo: false,
            desativado_em: agora,
          }),
        )
        .execute();

      if (this.auditoria) {
        await this.auditoria.registrar(tx, {
          usuarioId: ator.usuarioId ?? null,
          ip: ator.ip ?? null,
          acao: "alterar",
          entidade: "modulo",
          entidadeId: nome,
          antes: { ativo: antesAtivo },
          depois: { ativo: false },
        });
      }
    });
    this.invalidarCache();
  }
}

@Injectable()
export class ModuloAtivoGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(ModulosRegistryService) private readonly registry: ModulosRegistryService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const handler = context.getHandler();
    const classe = context.getClass();

    const permissao = this.reflector.getAllAndOverride<DeclaracaoPermissao | undefined>(
      CHAVE_PERMISSAO_ROTA,
      [handler, classe],
    );
    if (!permissao) {
      throw new DominioErro("SEM_PERMISSAO", "Rota sem permissão declarada");
    }

    const moduloDeclarado = this.reflector.getAllAndOverride<string | undefined>(
      CHAVE_MODULO_ROTA,
      [handler, classe],
    );
    const nomeModulo =
      moduloDeclarado ?? (permissao.tipo === "modulo" ? permissao.modulo : undefined);

    if (nomeModulo) {
      const ativo = await this.registry.estaAtivo(nomeModulo);
      if (!ativo) {
        throw new DominioErro("NAO_ENCONTRADO", "Módulo desativado");
      }
    }

    return true;
  }
}

export interface RotaInspecionada {
  metodo: string;
  caminho: string;
  controlador: string;
  manipulador: string;
  publica: boolean;
  permissao: DeclaracaoPermissao;
}

const NOME_METODO_HTTP: Record<number, string> = {
  [RequestMethod.GET]: "GET",
  [RequestMethod.POST]: "POST",
  [RequestMethod.PUT]: "PUT",
  [RequestMethod.PATCH]: "PATCH",
  [RequestMethod.DELETE]: "DELETE",
  [RequestMethod.ALL]: "ALL",
};

function juntarCaminhos(base: string, trecho: string): string {
  const limpoBase = base.replace(/^\/+|\/+$/g, "");
  const limpoTrecho = trecho.replace(/^\/+|\/+$/g, "");
  return `/${[limpoBase, limpoTrecho].filter(Boolean).join("/")}`;
}

export interface ContainerComModulos {
  get(token: typeof ModulesContainer): ModulesContainer;
}

export function verificarContratoRotasApp(
  origem: ModulesContainer | ContainerComModulos,
): RotaInspecionada[] {
  const modulesContainer =
    origem instanceof ModulesContainer ? origem : origem.get(ModulesContainer);
  const scanner = new MetadataScanner();
  const reflector = new Reflector();
  const rotas: RotaInspecionada[] = [];

  for (const modulo of modulesContainer.values()) {
    for (const wrapper of modulo.controllers.values()) {
      const instancia = wrapper.instance;
      const classe = wrapper.metatype;
      if (!instancia || typeof instancia !== "object" || !classe) {
        continue;
      }
      const prototipo = Object.getPrototypeOf(instancia) as object;
      const caminhoBase = (Reflect.getMetadata(PATH_METADATA, classe) as string | undefined) ?? "";
      const nomesMetodos = scanner.getAllMethodNames(prototipo);

      for (const nomeMetodo of nomesMetodos) {
        const metodoFn = (prototipo as Record<string, unknown>)[nomeMetodo];
        if (typeof metodoFn !== "function") {
          continue;
        }
        const metodoHttp = Reflect.getMetadata(METHOD_METADATA, metodoFn) as number | undefined;
        if (metodoHttp === undefined) {
          continue;
        }
        const caminhoMetodo =
          (Reflect.getMetadata(PATH_METADATA, metodoFn) as string | undefined) ?? "";
        const caminhoCompleto = juntarCaminhos(caminhoBase, caminhoMetodo);

        const permissao = reflector.getAllAndOverride(CHAVE_PERMISSAO_ROTA, [
          metodoFn as (...args: never[]) => unknown,
          classe as Type<unknown>,
        ]) as DeclaracaoPermissao | undefined;
        const nomeVerbo = NOME_METODO_HTTP[metodoHttp] ?? String(metodoHttp);
        if (!permissao) {
          throw new Error(
            `Rota ${nomeVerbo} ${caminhoCompleto} (${classe.name}.${nomeMetodo}) sem permissão declarada`,
          );
        }

        rotas.push({
          metodo: nomeVerbo,
          caminho: caminhoCompleto,
          controlador: classe.name,
          manipulador: nomeMetodo,
          publica: permissao.tipo === "publica",
          permissao,
        });
      }
    }
  }

  return rotas;
}
