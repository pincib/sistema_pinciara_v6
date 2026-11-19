import { AtualizarEdificioSchema, CriarEdificioSchema } from "@pinciara/shared";
import { Plus } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ErroApiCliente, type RespostaSessao, temPermissaoSessao } from "../api/cliente.js";
import {
  Botao,
  CampoForm,
  ConfirmacaoDialog,
  Drawer,
  EstadoTela,
  FormSecao,
  PaginaLista,
  TabelaDados,
  useToast,
} from "../design/index.js";
import {
  apagarEdificioApi,
  atualizarEdificioApi,
  criarEdificioApi,
  type EdificioDto,
  listarEdificiosApi,
} from "./cadastrosApi.js";

export function EdificiosPage({ sessao }: { sessao: RespostaSessao }) {
  const { notificar } = useToast();
  const podeEscrever = temPermissaoSessao(sessao, "cadastros", "escrever");
  const podeGerenciar = temPermissaoSessao(sessao, "cadastros", "gerenciar");

  const [busca, setBusca] = useState("");
  const [itens, setItens] = useState<EdificioDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [drawerAberto, setDrawerAberto] = useState(false);
  const [editando, setEditando] = useState<EdificioDto | null>(null);
  const [nome, setNome] = useState("");
  const [endereco, setEndereco] = useState("");
  const [administradora, setAdministradora] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [excluirAlvo, setExcluirAlvo] = useState<EdificioDto | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      setItens(await listarEdificiosApi(busca.trim() || undefined));
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao listar edifícios.");
    } finally {
      setCarregando(false);
    }
  }, [busca]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  function abrirNovo(): void {
    setEditando(null);
    setNome("");
    setEndereco("");
    setAdministradora("");
    setObservacoes("");
    setDrawerAberto(true);
  }

  function abrirEditar(ed: EdificioDto): void {
    setEditando(ed);
    setNome(ed.nome);
    setEndereco(ed.endereco);
    setAdministradora(ed.administradora ?? "");
    setObservacoes(ed.observacoes ?? "");
    setDrawerAberto(true);
  }

  async function salvar(evento: FormEvent): Promise<void> {
    evento.preventDefault();
    try {
      if (editando) {
        const parsed = AtualizarEdificioSchema.safeParse({
          versao: editando.versao,
          nome,
          endereco,
          administradora: administradora.trim() || null,
          observacoes: observacoes.trim() || null,
        });
        if (!parsed.success) {
          notificar("erro", parsed.error.issues[0]?.message ?? "Dados inválidos.");
          return;
        }
        const atualizado = await atualizarEdificioApi(editando.id, parsed.data);
        setItens((prev) => prev.map((x) => (x.id === atualizado.id ? atualizado : x)));
        notificar("sucesso", "Edifício atualizado.");
      } else {
        const parsed = CriarEdificioSchema.safeParse({
          nome,
          endereco,
          administradora: administradora.trim() || null,
          observacoes: observacoes.trim() || null,
        });
        if (!parsed.success) {
          notificar("erro", parsed.error.issues[0]?.message ?? "Dados inválidos.");
          return;
        }
        const criado = await criarEdificioApi(parsed.data);
        setItens((prev) => [criado, ...prev]);
        notificar("sucesso", `Edifício ${criado.codigo} cadastrado.`);
      }
      setDrawerAberto(false);
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Falha ao salvar edifício.",
      );
    }
  }

  async function confirmarExclusao(): Promise<void> {
    if (!excluirAlvo) {
      return;
    }
    try {
      await apagarEdificioApi(excluirAlvo.id);
      setItens((prev) => prev.filter((x) => x.id !== excluirAlvo.id));
      notificar("sucesso", "Edifício movido para a lixeira.");
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao excluir.");
    } finally {
      setExcluirAlvo(null);
    }
  }

  return (
    <PaginaLista
      titulo="Edifícios"
      subtitulo="Condomínios, prédios e administradoras."
      acoes={
        podeEscrever ? (
          <Botao
            variante="primario"
            icone={<Plus size={15} aria-hidden="true" />}
            onClick={abrirNovo}
          >
            Novo edifício
          </Botao>
        ) : undefined
      }
      busca={{
        valor: busca,
        rotulo: "Buscar edifício",
        placeholder: "Código, nome ou endereço...",
        onMudar: setBusca,
      }}
    >
      {carregando ? (
        <EstadoTela estado="carregando" titulo="Carregando edifícios..." />
      ) : erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
      ) : itens.length === 0 ? (
        <EstadoTela estado="vazio" titulo="Nenhum edifício cadastrado" />
      ) : (
        <TabelaDados
          legenda="Lista de edifícios"
          linhas={itens}
          obterId={(e) => e.id}
          colunas={[
            { chave: "codigo", titulo: "Código", renderizar: (e) => e.codigo },
            { chave: "nome", titulo: "Nome", renderizar: (e) => e.nome },
            { chave: "endereco", titulo: "Endereço", renderizar: (e) => e.endereco },
            {
              chave: "admin",
              titulo: "Administradora",
              renderizar: (e) => e.administradora ?? "-",
            },
            {
              chave: "acoes",
              titulo: "Ações",
              renderizar: (e) => (
                <div className="lista-acoes">
                  {podeEscrever ? (
                    <Botao tamanho="sm" onClick={() => abrirEditar(e)}>
                      Editar
                    </Botao>
                  ) : null}
                  {podeGerenciar ? (
                    <Botao tamanho="sm" variante="perigo" onClick={() => setExcluirAlvo(e)}>
                      Excluir
                    </Botao>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      )}

      <Drawer
        aberto={drawerAberto}
        titulo={editando ? "Editar edifício" : "Novo edifício"}
        onFechar={() => setDrawerAberto(false)}
      >
        <form onSubmit={(e) => void salvar(e)} noValidate>
          <FormSecao titulo="Dados do edifício" colunas={1}>
            <CampoForm
              rotulo="Nome"
              obrigatorio
              renderControle={({ id, required }) => (
                <input
                  id={id}
                  type="text"
                  className="campo-input"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  required={required}
                />
              )}
            />
            <CampoForm
              rotulo="Endereço"
              obrigatorio
              renderControle={({ id, required }) => (
                <input
                  id={id}
                  type="text"
                  className="campo-input"
                  value={endereco}
                  onChange={(e) => setEndereco(e.target.value)}
                  required={required}
                />
              )}
            />
            <CampoForm
              rotulo="Administradora"
              renderControle={({ id }) => (
                <input
                  id={id}
                  type="text"
                  className="campo-input"
                  value={administradora}
                  onChange={(e) => setAdministradora(e.target.value)}
                />
              )}
            />
            <CampoForm
              rotulo="Observações"
              renderControle={({ id }) => (
                <textarea
                  id={id}
                  rows={3}
                  className="campo-input"
                  style={{ height: "auto", padding: "8px 10px" }}
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                />
              )}
            />
          </FormSecao>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao variante="secundario" onClick={() => setDrawerAberto(false)}>
              Cancelar
            </Botao>
            <Botao type="submit" variante="primario">
              Salvar edifício
            </Botao>
          </div>
        </form>
      </Drawer>

      <ConfirmacaoDialog
        aberto={Boolean(excluirAlvo)}
        titulo="Mover edifício para lixeira"
        mensagem={`Enviar "${excluirAlvo?.nome ?? ""}" para a lixeira?`}
        destrutiva
        onConfirmar={() => void confirmarExclusao()}
        onCancelar={() => setExcluirAlvo(null)}
      />
    </PaginaLista>
  );
}
