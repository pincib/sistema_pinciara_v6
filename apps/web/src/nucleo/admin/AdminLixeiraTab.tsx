import type { ItemLixeiraDto } from "@pinciara/shared";
import { RotateCcw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import { formatarDataHoraPtBr } from "../../design/formatadores.js";
import {
  Botao,
  ConfirmacaoDialog,
  EstadoTela,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../../design/index.js";
import {
  apagarDefinitivoLixeiraApi,
  esvaziarLixeiraApi,
  listarLixeiraApi,
  restaurarLixeiraApi,
} from "../nucleoApi.js";

export function AdminLixeiraTab() {
  const { notificar } = useToast();
  const [itens, setItens] = useState<ItemLixeiraDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [entidadeFiltro, setEntidadeFiltro] = useState("");
  const [itemApagar, setItemApagar] = useState<ItemLixeiraDto | null>(null);

  const [esvaziarAberto, setEsvaziarAberto] = useState(false);
  const [contagemDigitada, setContagemDigitada] = useState("");
  const dialogEsvaziarRef = useRef<HTMLDialogElement>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      setItens(await listarLixeiraApi(entidadeFiltro || undefined));
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao listar lixeira.");
    } finally {
      setCarregando(false);
    }
  }, [entidadeFiltro]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    const dialog = dialogEsvaziarRef.current;
    if (!dialog) {
      return;
    }
    if (esvaziarAberto) {
      if (typeof dialog.showModal === "function") {
        if (!dialog.open) {
          dialog.showModal();
        }
      } else {
        dialog.setAttribute("open", "");
      }
    } else if (typeof dialog.close === "function" && dialog.open) {
      dialog.close();
    } else {
      dialog.removeAttribute("open");
    }
  }, [esvaziarAberto]);

  async function restaurar(item: ItemLixeiraDto): Promise<void> {
    try {
      await restaurarLixeiraApi(item.entidade, item.id);
      setItens((prev) => prev.filter((x) => !(x.entidade === item.entidade && x.id === item.id)));
      notificar("sucesso", "Registro restaurado.");
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao restaurar.");
    }
  }

  async function confirmarApagarDefinitivo(): Promise<void> {
    if (!itemApagar) {
      return;
    }
    try {
      await apagarDefinitivoLixeiraApi(itemApagar.entidade, itemApagar.id);
      setItens((prev) =>
        prev.filter((x) => !(x.entidade === itemApagar.entidade && x.id === itemApagar.id)),
      );
      notificar("sucesso", "Registro removido permanentemente.");
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao remover item.");
    } finally {
      setItemApagar(null);
    }
  }

  async function confirmarEsvaziar(): Promise<void> {
    if (contagemDigitada.trim() !== String(itens.length)) {
      notificar("erro", `Informe exatamente ${itens.length} para confirmar.`);
      return;
    }
    try {
      const res = await esvaziarLixeiraApi(itens.length);
      setItens([]);
      setEsvaziarAberto(false);
      setContagemDigitada("");
      notificar("sucesso", `${res.removidos} registro(s) removido(s) da lixeira.`);
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao esvaziar.");
    }
  }

  return (
    <section aria-label="Lixeira do sistema">
      <div className="lista-cabecalho" style={{ marginBottom: 12 }}>
        <div className="admin-filtros-linha" style={{ marginBottom: 0 }}>
          <div className="campo-grupo">
            <label htmlFor="lixeira-entidade" className="campo-rotulo">
              Entidade
            </label>
            <input
              id="lixeira-entidade"
              type="text"
              className="campo-input"
              value={entidadeFiltro}
              onChange={(e) => setEntidadeFiltro(e.target.value)}
              placeholder="ex.: imovel, pessoa, nota"
            />
          </div>
          <Botao onClick={() => void carregar()}>Atualizar</Botao>
        </div>

        <Botao
          variante="perigo"
          icone={<Trash2 size={15} aria-hidden="true" />}
          disabled={itens.length === 0}
          onClick={() => {
            setContagemDigitada("");
            setEsvaziarAberto(true);
          }}
        >
          Esvaziar lixeira
        </Botao>
      </div>

      {carregando ? (
        <EstadoTela estado="carregando" titulo="Carregando lixeira..." />
      ) : erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
      ) : itens.length === 0 ? (
        <EstadoTela estado="vazio" titulo="Lixeira vazia" />
      ) : (
        <TabelaDados
          legenda="Registros na lixeira"
          linhas={itens}
          obterId={(i) => `${i.entidade}-${i.id}`}
          colunas={[
            {
              chave: "entidade",
              titulo: "Tipo",
              renderizar: (i) => <SeloStatus tom="neutro" texto={i.entidade} />,
            },
            { chave: "codigo", titulo: "Código", renderizar: (i) => i.codigo ?? i.id },
            { chave: "titulo", titulo: "Descrição", renderizar: (i) => i.titulo },
            {
              chave: "deletado",
              titulo: "Excluído em",
              renderizar: (i) =>
                i.deletado_em ? formatarDataHoraPtBr(new Date(i.deletado_em)) : "-",
            },
            {
              chave: "acoes",
              titulo: "Ações",
              renderizar: (i) => (
                <div className="lista-acoes">
                  <Botao
                    tamanho="sm"
                    icone={<RotateCcw size={14} aria-hidden="true" />}
                    aria-label={`Restaurar ${i.codigo ?? i.titulo}`}
                    onClick={() => void restaurar(i)}
                  >
                    Restaurar
                  </Botao>
                  <Botao tamanho="sm" variante="perigo" onClick={() => setItemApagar(i)}>
                    Apagar definitivo
                  </Botao>
                </div>
              ),
            },
          ]}
        />
      )}

      <ConfirmacaoDialog
        aberto={Boolean(itemApagar)}
        titulo="Apagar definitivamente"
        mensagem={`Remover "${itemApagar?.titulo ?? ""}" sem possibilidade de restauração?`}
        destrutiva
        onConfirmar={() => void confirmarApagarDefinitivo()}
        onCancelar={() => setItemApagar(null)}
      />

      <dialog
        ref={dialogEsvaziarRef}
        className="modal-confirmacao"
        aria-labelledby="titulo-esvaziar-lixeira"
      >
        <h2 id="titulo-esvaziar-lixeira" className="drawer-titulo">
          Esvaziar lixeira
        </h2>
        <p style={{ margin: 0 }}>
          Digite <strong>{itens.length}</strong> para confirmar a remoção definitiva de todos os
          itens exibidos na lixeira.
        </p>
        <div className="campo-grupo">
          <label htmlFor="confirmar-contagem-lixeira" className="campo-rotulo">
            Quantidade de itens
          </label>
          <input
            id="confirmar-contagem-lixeira"
            type="number"
            className="campo-input"
            value={contagemDigitada}
            onChange={(e) => setContagemDigitada(e.target.value)}
          />
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <Botao variante="secundario" onClick={() => setEsvaziarAberto(false)}>
            Cancelar
          </Botao>
          <Botao variante="perigo" onClick={() => void confirmarEsvaziar()}>
            Confirmar esvaziamento
          </Botao>
        </div>
      </dialog>
    </section>
  );
}
