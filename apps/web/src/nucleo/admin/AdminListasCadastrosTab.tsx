import {
  CriarItemListaSchema,
  LISTAS_SISTEMA,
  type NomeListaSistema,
  TIPOS_REGISTRO_CONFIG_CADASTRO,
  type TipoRegistroConfigCadastro,
} from "@pinciara/shared";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import { Botao, EstadoTela, SeloStatus, TabelaDados, useToast } from "../../design/index.js";
import {
  atualizarItemSistemaApi,
  type ConfiguracaoCadastroDto,
  criarItemSistemaApi,
  type ItemListaSistemaDto,
  listarConfiguracoesCadastrosApi,
  listarItensSistemaApi,
  salvarConfiguracoesCadastrosApi,
} from "../nucleoApi.js";

const ROTULOS_LISTA: Record<NomeListaSistema, string> = {
  portais_origem: "Portais de origem",
  tipos_piso: "Tipos de piso",
  tipos_imovel: "Tipos de imóvel",
};

export function AdminListasCadastrosTab() {
  const { notificar } = useToast();
  const [listaSelecionada, setListaSelecionada] = useState<NomeListaSistema>("portais_origem");
  const [itens, setItens] = useState<ItemListaSistemaDto[]>([]);
  const [novoNome, setNovoNome] = useState("");
  const [novoCodigo, setNovoCodigo] = useState("");
  const [carregandoListas, setCarregandoListas] = useState(true);

  const [tipoConfig, setTipoConfig] = useState<TipoRegistroConfigCadastro | "">("");
  const [configs, setConfigs] = useState<ConfiguracaoCadastroDto[]>([]);
  const [carregandoConfigs, setCarregandoConfigs] = useState(true);
  const [salvandoConfigs, setSalvandoConfigs] = useState(false);

  const carregarLista = useCallback(async () => {
    setCarregandoListas(true);
    try {
      setItens(await listarItensSistemaApi(listaSelecionada));
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar lista.",
      );
    } finally {
      setCarregandoListas(false);
    }
  }, [listaSelecionada, notificar]);

  const carregarConfigs = useCallback(async () => {
    setCarregandoConfigs(true);
    try {
      setConfigs(await listarConfiguracoesCadastrosApi(tipoConfig || undefined));
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar configurações.",
      );
    } finally {
      setCarregandoConfigs(false);
    }
  }, [notificar, tipoConfig]);

  useEffect(() => {
    void carregarLista();
  }, [carregarLista]);

  useEffect(() => {
    void carregarConfigs();
  }, [carregarConfigs]);

  async function adicionarItem(evento: FormEvent): Promise<void> {
    evento.preventDefault();
    const parsed = CriarItemListaSchema.safeParse({
      nome: novoNome,
      codigo: novoCodigo.trim() || undefined,
      ordem: (itens.length + 1) * 10,
    });
    if (!parsed.success) {
      notificar("erro", parsed.error.issues[0]?.message ?? "Item inválido.");
      return;
    }
    try {
      const criado = await criarItemSistemaApi(listaSelecionada, parsed.data);
      setItens((prev) => [...prev, criado]);
      setNovoNome("");
      setNovoCodigo("");
      notificar("sucesso", "Item adicionado à lista.");
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao criar item.");
    }
  }

  async function alternarItemLista(item: ItemListaSistemaDto): Promise<void> {
    try {
      const atualizado = await atualizarItemSistemaApi(listaSelecionada, item.id, {
        ativo: !item.ativo,
      });
      setItens((prev) => prev.map((x) => (x.id === atualizado.id ? atualizado : x)));
      notificar("sucesso", atualizado.ativo ? "Item ativado." : "Item desativado.");
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao atualizar item.",
      );
    }
  }

  function alternarConfigAtivo(cfg: ConfiguracaoCadastroDto): void {
    if (cfg.travado_prd) {
      return;
    }
    setConfigs((prev) =>
      prev.map((c) => {
        if (c.tipo_registro !== cfg.tipo_registro || c.campo !== cfg.campo) {
          return c;
        }
        const proximoAtivo = !c.ativo;
        return {
          ...c,
          ativo: proximoAtivo,
          obrigatorio: proximoAtivo ? c.obrigatorio : false,
        };
      }),
    );
  }

  function alternarConfigObrigatorio(cfg: ConfiguracaoCadastroDto): void {
    if (cfg.travado_prd) {
      return;
    }
    setConfigs((prev) =>
      prev.map((c) => {
        if (c.tipo_registro !== cfg.tipo_registro || c.campo !== cfg.campo) {
          return c;
        }
        const proximoObrig = !c.obrigatorio;
        return {
          ...c,
          ativo: proximoObrig ? true : c.ativo,
          obrigatorio: proximoObrig,
        };
      }),
    );
  }

  async function salvarConfigs(): Promise<void> {
    setSalvandoConfigs(true);
    try {
      const editaveis = configs.filter((c) => !c.travado_prd);
      const lote = (editaveis.length > 0 ? editaveis : configs).map((c) => ({
        tipo_registro: c.tipo_registro,
        campo: c.campo,
        ativo: c.ativo,
        obrigatorio: c.obrigatorio,
      }));
      if (lote.length > 0) {
        await salvarConfiguracoesCadastrosApi(lote);
      }
      notificar("sucesso", "Configurações de cadastros salvas.");
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao salvar configurações.",
      );
    } finally {
      setSalvandoConfigs(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <section className="cartao" aria-label="Listas do sistema">
        <div className="lista-cabecalho" style={{ marginBottom: 12 }}>
          <h2 className="titulo-pagina" style={{ margin: 0 }}>
            Listas do sistema
          </h2>
          <div className="campo-grupo">
            <label htmlFor="seletor-lista-sistema" className="campo-rotulo">
              Lista
            </label>
            <select
              id="seletor-lista-sistema"
              className="campo-input"
              value={listaSelecionada}
              onChange={(e) => setListaSelecionada(e.target.value as NomeListaSistema)}
            >
              {LISTAS_SISTEMA.map((l) => (
                <option key={l} value={l}>
                  {ROTULOS_LISTA[l]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <form className="admin-filtros-linha" onSubmit={(e) => void adicionarItem(e)}>
          <div className="campo-grupo">
            <label htmlFor="lista-novo-nome" className="campo-rotulo">
              Novo item
            </label>
            <input
              id="lista-novo-nome"
              type="text"
              className="campo-input"
              value={novoNome}
              onChange={(e) => setNovoNome(e.target.value)}
              placeholder="Nome do item"
            />
          </div>
          <div className="campo-grupo">
            <label htmlFor="lista-novo-codigo" className="campo-rotulo">
              Código (opcional)
            </label>
            <input
              id="lista-novo-codigo"
              type="text"
              className="campo-input"
              value={novoCodigo}
              onChange={(e) => setNovoCodigo(e.target.value)}
              placeholder="ex.: ZAP"
            />
          </div>
          <Botao type="submit" variante="primario">
            Adicionar item
          </Botao>
        </form>

        {carregandoListas ? (
          <EstadoTela estado="carregando" titulo="Carregando itens da lista..." />
        ) : (
          <TabelaDados
            legenda={`Itens da lista ${ROTULOS_LISTA[listaSelecionada]}`}
            linhas={itens}
            obterId={(i) => i.id}
            colunas={[
              { chave: "nome", titulo: "Nome", renderizar: (i) => i.nome },
              { chave: "codigo", titulo: "Código", renderizar: (i) => i.codigo ?? "-" },
              { chave: "ordem", titulo: "Ordem", numerica: true, renderizar: (i) => i.ordem },
              {
                chave: "ativo",
                titulo: "Estado",
                renderizar: (i) => (
                  <SeloStatus
                    tom={i.ativo ? "ok" : "neutro"}
                    texto={i.ativo ? "Ativo" : "Inativo"}
                  />
                ),
              },
              {
                chave: "acao",
                titulo: "Ação",
                renderizar: (i) => (
                  <Botao tamanho="sm" onClick={() => void alternarItemLista(i)}>
                    {i.ativo ? "Inativar" : "Reativar"}
                  </Botao>
                ),
              },
            ]}
          />
        )}
      </section>

      <section className="cartao" aria-label="Configuração de campos de cadastros">
        <div className="lista-cabecalho" style={{ marginBottom: 12 }}>
          <div>
            <h2 className="titulo-pagina" style={{ margin: 0 }}>
              Campos de cadastros
            </h2>
            <p className="texto-apoio">
              Campos obrigatórios por regra do sistema permanecem ativos e bloqueados.
            </p>
          </div>
          <div className="lista-acoes">
            <select
              aria-label="Filtrar tipo de cadastro"
              className="campo-input"
              value={tipoConfig}
              onChange={(e) => setTipoConfig(e.target.value as TipoRegistroConfigCadastro | "")}
            >
              <option value="">Todos os cadastros</option>
              {TIPOS_REGISTRO_CONFIG_CADASTRO.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <Botao
              variante="primario"
              onClick={() => void salvarConfigs()}
              disabled={salvandoConfigs}
            >
              Salvar configurações
            </Botao>
          </div>
        </div>

        {carregandoConfigs ? (
          <EstadoTela estado="carregando" titulo="Carregando configurações..." />
        ) : (
          <TabelaDados
            legenda="Configurações de visibilidade e obrigatoriedade de campos"
            linhas={configs}
            obterId={(c) => `${c.tipo_registro}.${c.campo}`}
            colunas={[
              { chave: "tipo", titulo: "Cadastro", renderizar: (c) => c.tipo_registro },
              { chave: "rotulo", titulo: "Campo", renderizar: (c) => c.rotulo },
              {
                chave: "ativo",
                titulo: "Ativo",
                renderizar: (c) => (
                  <input
                    type="checkbox"
                    checked={c.ativo}
                    disabled={c.travado_prd}
                    aria-label={`${c.rotulo} ativo`}
                    onChange={() => alternarConfigAtivo(c)}
                  />
                ),
              },
              {
                chave: "obrigatorio",
                titulo: "Obrigatório",
                renderizar: (c) => (
                  <input
                    type="checkbox"
                    checked={c.obrigatorio}
                    disabled={c.travado_prd}
                    aria-label={`${c.rotulo} obrigatório`}
                    onChange={() => alternarConfigObrigatorio(c)}
                  />
                ),
              },
              {
                chave: "prd",
                titulo: "Regra",
                renderizar: (c) =>
                  c.travado_prd ? (
                    <SeloStatus tom="aviso" texto="Obrigatório do sistema" />
                  ) : (
                    <SeloStatus tom="neutro" texto="Configurável" />
                  ),
              },
            ]}
          />
        )}
      </section>
    </div>
  );
}
