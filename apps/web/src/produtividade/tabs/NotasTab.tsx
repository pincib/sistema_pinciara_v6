import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Star, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import { formatarDataHoraPtBr } from "../../design/formatadores.js";
import {
  Arvore,
  Botao,
  CampoForm,
  Drawer,
  EstadoTela,
  type NoArvore,
  useToast,
} from "../../design/index.js";
import {
  apagarNotaApi,
  atualizarNotaApi,
  criarNotaApi,
  favoritarNotaApi,
  listarNotasApi,
  listarVersoesNotaApi,
  type NotaArvoreDto,
  type NotaDto,
  type NotaVersaoDto,
  restaurarVersaoNotaApi,
} from "../produtividadeApi.js";

function mapearArvore(nos: readonly NotaArvoreDto[]): NoArvore[] {
  return nos.map((n) => ({
    id: String(n.id),
    titulo: n.titulo,
    ...(n.filhos.length > 0 ? { filhos: mapearArvore(n.filhos) } : {}),
  }));
}

export function NotasTab({ podeEscrever }: { podeEscrever: boolean }) {
  const { notificar } = useToast();
  const [notas, setNotas] = useState<NotaDto[]>([]);
  const [arvore, setArvore] = useState<NotaArvoreDto[]>([]);
  const [verLixeira, setVerLixeira] = useState(false);
  const [selecionadaId, setSelecionadaId] = useState<number | null>(null);
  const [tituloNota, setTituloNota] = useState("");
  const [imovelIdStr, setImovelIdStr] = useState("");
  const [leadIdStr, setLeadIdStr] = useState("");
  const [pessoaIdStr, setPessoaIdStr] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [drawerVersoes, setDrawerVersoes] = useState(false);
  const [versoes, setVersoes] = useState<NotaVersaoDto[]>([]);

  const selecionada = notas.find((n) => n.id === selecionadaId) ?? null;

  const conteudoEditor =
    selecionada?.conteudo &&
    typeof selecionada.conteudo === "object" &&
    "type" in selecionada.conteudo &&
    typeof (selecionada.conteudo as { type?: unknown }).type === "string"
      ? selecionada.conteudo
      : { type: "doc", content: [{ type: "paragraph" }] };

  const editor = useEditor(
    {
      extensions: [StarterKit],
      injectCSS: false,
      content: conteudoEditor,
      editable: podeEscrever && !verLixeira,
    },
    [selecionada?.id, selecionada?.versao, podeEscrever, verLixeira],
  );

  const carregar = useCallback(
    async (signal?: AbortSignal) => {
      setCarregando(true);
      setErro(null);
      try {
        const res = await listarNotasApi(verLixeira ? "lixeira" : "ativa");
        if (signal?.aborted) {
          return;
        }
        setNotas(res.dados);
        setArvore(res.arvore);
      } catch (causa) {
        if (signal?.aborted) {
          return;
        }
        setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar notas.");
      } finally {
        if (!signal?.aborted) {
          setCarregando(false);
        }
      }
    },
    [verLixeira],
  );

  useEffect(() => {
    const controller = new AbortController();
    void carregar(controller.signal);
    return () => controller.abort();
  }, [carregar]);

  function selecionar(idStr: string) {
    const idNum = Number.parseInt(idStr, 10);
    const n = notas.find((x) => x.id === idNum);
    setSelecionadaId(idNum);
    setTituloNota(n?.titulo ?? "");
    setImovelIdStr(n?.imovel_id ? String(n.imovel_id) : "");
    setLeadIdStr(n?.lead_id ? String(n.lead_id) : "");
    setPessoaIdStr(n?.pessoa_id ? String(n.pessoa_id) : "");
  }

  async function criarNovaNota() {
    try {
      const nova = await criarNotaApi({
        titulo: "Nova nota",
        conteudo: { type: "doc", content: [{ type: "paragraph" }] },
        parent_id: selecionadaId,
      });
      setSelecionadaId(nova.id);
      setTituloNota(nova.titulo);
      notificar("sucesso", "Nota criada.");
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao criar nota.");
    }
  }

  async function salvarNota() {
    if (!selecionada) {
      return;
    }
    const jsonDoc = editor?.getJSON() ?? selecionada.conteudo;
    const parseId = (v: string) => {
      const n = Number.parseInt(v.trim(), 10);
      return Number.isInteger(n) && n > 0 ? n : null;
    };
    try {
      await atualizarNotaApi(selecionada.id, {
        versao: selecionada.versao,
        titulo: tituloNota.trim() || selecionada.titulo,
        conteudo: jsonDoc,
        imovel_id: parseId(imovelIdStr),
        lead_id: parseId(leadIdStr),
        pessoa_id: parseId(pessoaIdStr),
      });
      notificar("sucesso", "Nota salva.");
      await carregar();
    } catch (causa) {
      if (causa instanceof ErroApiCliente && causa.status === 409) {
        notificar(
          "erro",
          "Esta nota foi alterada por outro usuário. Recarregando versão mais recente.",
        );
        await carregar();
        return;
      }
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao salvar nota.");
    }
  }

  async function abrirVersoes() {
    if (!selecionada) {
      return;
    }
    try {
      const res = await listarVersoesNotaApi(selecionada.id);
      setVersoes(res.dados);
      setDrawerVersoes(true);
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar versões.",
      );
    }
  }

  if (carregando) {
    return <EstadoTela estado="carregando" titulo="Carregando notas..." />;
  }
  if (erro) {
    return <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />;
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "280px 1fr", gap: 16 }}>
      <aside
        className="cartao"
        style={{ padding: 12, display: "grid", gap: 10, alignContent: "start" }}
      >
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {podeEscrever && !verLixeira ? (
            <Botao tamanho="sm" onClick={() => void criarNovaNota()}>
              Nova nota
            </Botao>
          ) : null}
          <Botao
            tamanho="sm"
            variante="secundario"
            onClick={() => {
              setVerLixeira((v) => !v);
              setSelecionadaId(null);
            }}
          >
            {verLixeira ? "Ver ativas" : "Lixeira"}
          </Botao>
        </div>

        <Arvore
          titulo="Páginas"
          itens={mapearArvore(arvore)}
          selecionadoId={selecionadaId ? String(selecionadaId) : null}
          onSelecionar={selecionar}
        />
      </aside>

      <section className="cartao" style={{ padding: 16, display: "grid", gap: 12 }}>
        {!selecionada ? (
          <EstadoTela
            estado="vazio"
            titulo="Selecione uma nota na árvore"
            descricao="Ou clique em Nova nota para iniciar um documento estruturado em blocos."
          />
        ) : (
          <>
            <div
              style={{
                display: "flex",
                gap: 10,
                alignItems: "flex-end",
                flexWrap: "wrap",
                justifyContent: "space-between",
              }}
            >
              <div style={{ flex: 1, minWidth: 220 }}>
                <CampoForm
                  rotulo="Título da página"
                  renderControle={({ id }) => (
                    <input
                      id={id}
                      type="text"
                      value={tituloNota}
                      onChange={(e) => setTituloNota(e.target.value)}
                      readOnly={!podeEscrever || verLixeira}
                    />
                  )}
                />
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <CampoForm
                  rotulo="Imóvel ID"
                  renderControle={({ id }) => (
                    <input
                      id={id}
                      type="number"
                      min={1}
                      style={{ width: 92 }}
                      value={imovelIdStr}
                      onChange={(e) => setImovelIdStr(e.target.value)}
                      readOnly={!podeEscrever || verLixeira}
                      placeholder="—"
                    />
                  )}
                />
                <CampoForm
                  rotulo="Lead ID"
                  renderControle={({ id }) => (
                    <input
                      id={id}
                      type="number"
                      min={1}
                      style={{ width: 92 }}
                      value={leadIdStr}
                      onChange={(e) => setLeadIdStr(e.target.value)}
                      readOnly={!podeEscrever || verLixeira}
                      placeholder="—"
                    />
                  )}
                />
                <CampoForm
                  rotulo="Proprietário ID"
                  renderControle={({ id }) => (
                    <input
                      id={id}
                      type="number"
                      min={1}
                      style={{ width: 108 }}
                      value={pessoaIdStr}
                      onChange={(e) => setPessoaIdStr(e.target.value)}
                      readOnly={!podeEscrever || verLixeira}
                      placeholder="—"
                    />
                  )}
                />
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <Botao
                  tamanho="sm"
                  variante="secundario"
                  icone={<Star size={14} aria-hidden="true" />}
                  onClick={() =>
                    void favoritarNotaApi(selecionada.id, !selecionada.favorita)
                      .then(() => carregar())
                      .catch((causa: unknown) =>
                        notificar(
                          "erro",
                          causa instanceof ErroApiCliente
                            ? causa.message
                            : "Erro ao atualizar favorita.",
                        ),
                      )
                  }
                >
                  {selecionada.favorita ? "Favorita" : "Favoritar"}
                </Botao>
                <Botao tamanho="sm" variante="secundario" onClick={() => void abrirVersoes()}>
                  Versões
                </Botao>
                {podeEscrever && !verLixeira ? (
                  <>
                    <Botao tamanho="sm" onClick={() => void salvarNota()}>
                      Salvar nota
                    </Botao>
                    <Botao
                      tamanho="sm"
                      variante="perigo"
                      icone={<Trash2 size={14} aria-hidden="true" />}
                      onClick={() =>
                        void apagarNotaApi(selecionada.id)
                          .then(() => {
                            setSelecionadaId(null);
                            return carregar();
                          })
                          .catch((causa: unknown) =>
                            notificar(
                              "erro",
                              causa instanceof ErroApiCliente
                                ? causa.message
                                : "Erro ao enviar nota para lixeira.",
                            ),
                          )
                      }
                    >
                      Lixeira
                    </Botao>
                  </>
                ) : null}
              </div>
            </div>

            {podeEscrever && !verLixeira && editor ? (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <Botao
                  tamanho="sm"
                  variante="secundario"
                  onClick={() => editor.chain().focus().toggleBold().run()}
                >
                  Negrito
                </Botao>
                <Botao
                  tamanho="sm"
                  variante="secundario"
                  onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                >
                  Subtítulo
                </Botao>
                <Botao
                  tamanho="sm"
                  variante="secundario"
                  onClick={() => editor.chain().focus().toggleBulletList().run()}
                >
                  Lista
                </Botao>
              </div>
            ) : null}

            <div
              style={{
                border: "1px solid var(--border)",
                borderRadius: "var(--radius)",
                padding: 12,
                minHeight: 220,
                background: "var(--surface-2)",
              }}
            >
              <EditorContent editor={editor} />
            </div>
          </>
        )}
      </section>

      <Drawer
        aberto={drawerVersoes}
        titulo="Histórico de versões"
        onFechar={() => setDrawerVersoes(false)}
      >
        <div style={{ display: "grid", gap: 8 }}>
          {versoes.map((v) => (
            <div key={v.id} className="cartao" style={{ padding: 10, fontSize: 13 }}>
              <div>
                <strong>Versão {v.versao}</strong> · {v.titulo}
              </div>
              <div style={{ fontSize: 12, color: "var(--muted)" }}>
                {formatarDataHoraPtBr(v.criado_em)}
              </div>
              {podeEscrever && selecionada ? (
                <Botao
                  tamanho="sm"
                  variante="secundario"
                  style={{ marginTop: 6 }}
                  onClick={() =>
                    void restaurarVersaoNotaApi(selecionada.id, v.versao)
                      .then(() => {
                        setDrawerVersoes(false);
                        void carregar();
                      })
                      .catch(() => notificar("erro", "Erro ao restaurar versão."))
                  }
                >
                  Restaurar versão
                </Botao>
              ) : null}
            </div>
          ))}
        </div>
      </Drawer>
    </div>
  );
}
