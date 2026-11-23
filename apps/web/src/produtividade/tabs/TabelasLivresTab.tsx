import {
  type ColunaTabelaLivreInput,
  TIPOS_COLUNA_TABELA_LIVRE,
  type TipoColunaTabelaLivre,
} from "@pinciara/shared";
import { Download } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import { Botao, CampoForm, Drawer, EstadoTela, TabelaDados, useToast } from "../../design/index.js";
import {
  atualizarEsquemaTabelaLivreApi,
  buscarTabelaLivreApi,
  criarLinhaTabelaLivreApi,
  criarTabelaLivreApi,
  exportarCsvTabelaLivreApi,
  gravarCsvTabelaLivreApi,
  listarLinhasTabelaLivreApi,
  listarTabelasLivresApi,
  previaCsvTabelaLivreApi,
  type TabelaLivreDto,
  type TabelaLivreLinhaDto,
} from "../produtividadeApi.js";

export function TabelasLivresTab({ podeEscrever }: { podeEscrever: boolean }) {
  const { notificar } = useToast();
  const [tabelas, setTabelas] = useState<TabelaLivreDto[]>([]);
  const [tabelaAtivaId, setTabelaAtivaId] = useState<number | null>(null);
  const [tabelaAtiva, setTabelaAtiva] = useState<TabelaLivreDto | null>(null);
  const [linhas, setLinhas] = useState<TabelaLivreLinhaDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [drawerNovaTab, setDrawerNovaTab] = useState(false);
  const [novoNomeTab, setNovoNomeTab] = useState("");
  const [novaColNome, setNovaColNome] = useState("Nome");

  const [drawerColuna, setDrawerColuna] = useState(false);
  const [colNome, setColNome] = useState("");
  const [colTipo, setColTipo] = useState<TipoColunaTabelaLivre>("texto");
  const [colOpcoes, setColOpcoes] = useState("");

  const [drawerLinha, setDrawerLinha] = useState(false);
  const [valoresLinha, setValoresLinha] = useState<Record<string, string>>({});

  const [drawerCsv, setDrawerCsv] = useState(false);
  const [conteudoCsv, setConteudoCsv] = useState("");
  const [previaCsv, setPreviaCsv] = useState<{
    total_linhas: number;
    validas: number;
    rejeicoes: Array<{ linha: number; coluna?: string; motivo: string }>;
  } | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const res = await listarTabelasLivresApi();
      setTabelas(res.dados);
      const idAlvo = tabelaAtivaId ?? res.dados[0]?.id ?? null;
      setTabelaAtivaId(idAlvo);
      if (idAlvo !== null) {
        const [tab, ls] = await Promise.all([
          buscarTabelaLivreApi(idAlvo),
          listarLinhasTabelaLivreApi(idAlvo),
        ]);
        setTabelaAtiva(tab);
        setLinhas(ls.dados);
      } else {
        setTabelaAtiva(null);
        setLinhas([]);
      }
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar tabelas livres.");
    } finally {
      setCarregando(false);
    }
  }, [tabelaAtivaId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function criarTabela(e: FormEvent) {
    e.preventDefault();
    if (!novoNomeTab.trim()) {
      return;
    }
    const idCol =
      novaColNome
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_") || "col_1";
    try {
      const criada = await criarTabelaLivreApi({
        nome: novoNomeTab.trim(),
        esquema: [
          {
            id: idCol,
            nome: novaColNome.trim() || "Coluna 1",
            tipo: "texto",
            opcoes: [],
            ativa: true,
          },
        ],
      });
      setTabelaAtivaId(criada.id);
      setDrawerNovaTab(false);
      setNovoNomeTab("");
      notificar("sucesso", `Tabela "${criada.nome}" criada.`);
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao criar tabela.");
    }
  }

  async function adicionarColuna(e: FormEvent) {
    e.preventDefault();
    if (!tabelaAtiva || !colNome.trim()) {
      return;
    }
    const idCol =
      colNome
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_") || `col_${Date.now()}`;
    const novaCol: ColunaTabelaLivreInput = {
      id: idCol,
      nome: colNome.trim(),
      tipo: colTipo,
      opcoes:
        colTipo === "selecao"
          ? colOpcoes
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
      ativa: true,
    };
    try {
      await atualizarEsquemaTabelaLivreApi(tabelaAtiva.id, [...tabelaAtiva.esquema, novaCol]);
      setDrawerColuna(false);
      setColNome("");
      setColOpcoes("");
      notificar("sucesso", "Coluna adicionada.");
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao alterar esquema.",
      );
    }
  }

  async function adicionarLinha(e: FormEvent) {
    e.preventDefault();
    if (!tabelaAtiva) {
      return;
    }
    const dados: Record<string, unknown> = {};
    for (const col of tabelaAtiva.colunas_ativas) {
      const v = valoresLinha[col.id] ?? "";
      if (col.tipo === "inteiro") {
        dados[col.id] = v ? Number.parseInt(v, 10) : null;
      } else if (col.tipo === "booleano") {
        dados[col.id] = v === "true";
      } else {
        dados[col.id] = v;
      }
    }
    try {
      await criarLinhaTabelaLivreApi(tabelaAtiva.id, dados);
      setDrawerLinha(false);
      setValoresLinha({});
      notificar("sucesso", "Linha adicionada.");
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao inserir linha.");
    }
  }

  async function validarPreviaCsv() {
    if (!tabelaAtiva || !conteudoCsv.trim()) {
      return;
    }
    try {
      const res = await previaCsvTabelaLivreApi(tabelaAtiva.id, conteudoCsv);
      setPreviaCsv(res);
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro na prévia do CSV.");
    }
  }

  async function confirmarCsv() {
    if (!tabelaAtiva || !conteudoCsv.trim()) {
      return;
    }
    try {
      const res = await gravarCsvTabelaLivreApi(tabelaAtiva.id, conteudoCsv);
      notificar("sucesso", `${res.inseridas} linha(s) importada(s).`);
      setDrawerCsv(false);
      setConteudoCsv("");
      setPreviaCsv(null);
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao importar CSV.");
    }
  }

  if (carregando) {
    return <EstadoTela estado="carregando" titulo="Carregando tabelas livres..." />;
  }
  if (erro) {
    return <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />;
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div
        className="cartao"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <CampoForm
          rotulo="Tabela livre"
          renderControle={({ id }) => (
            <select
              id={id}
              value={tabelaAtivaId ?? ""}
              onChange={(e) => setTabelaAtivaId(Number.parseInt(e.target.value, 10))}
            >
              {tabelas.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </select>
          )}
        />
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {tabelaAtiva ? (
            <>
              <Botao
                tamanho="sm"
                variante="secundario"
                icone={<Download size={14} aria-hidden="true" />}
                onClick={() =>
                  void exportarCsvTabelaLivreApi(tabelaAtiva.id).catch(() =>
                    notificar("erro", "Erro ao exportar CSV."),
                  )
                }
              >
                Exportar CSV
              </Botao>
              {podeEscrever ? (
                <>
                  <Botao tamanho="sm" variante="secundario" onClick={() => setDrawerCsv(true)}>
                    Importar CSV
                  </Botao>
                  <Botao tamanho="sm" variante="secundario" onClick={() => setDrawerColuna(true)}>
                    Nova coluna
                  </Botao>
                  <Botao tamanho="sm" onClick={() => setDrawerLinha(true)}>
                    Nova linha
                  </Botao>
                </>
              ) : null}
            </>
          ) : null}
          {podeEscrever ? (
            <Botao tamanho="sm" variante="secundario" onClick={() => setDrawerNovaTab(true)}>
              Nova tabela
            </Botao>
          ) : null}
        </div>
      </div>

      {!tabelaAtiva ? (
        <EstadoTela
          estado="vazio"
          titulo="Nenhuma tabela livre criada"
          descricao="Crie planilhas dinâmicas personalizadas por setor ou imóvel."
        />
      ) : linhas.length === 0 ? (
        <EstadoTela
          estado="vazio"
          titulo="Tabela vazia"
          descricao="Adicione linhas manualmente ou importe via CSV."
        />
      ) : (
        <TabelaDados
          legenda={tabelaAtiva.nome}
          linhas={linhas}
          obterId={(l) => l.id}
          colunas={tabelaAtiva.colunas_ativas.map((col) => ({
            chave: col.id,
            titulo: `${col.nome} (${col.tipo})`,
            numerica: col.tipo === "inteiro" || col.tipo === "dinheiro",
            renderizar: (l: TabelaLivreLinhaDto) => String(l.dados[col.id] ?? "-"),
          }))}
        />
      )}

      <Drawer
        aberto={drawerNovaTab}
        titulo="Nova tabela livre"
        onFechar={() => setDrawerNovaTab(false)}
      >
        <form onSubmit={(e) => void criarTabela(e)} style={{ display: "grid", gap: 12 }}>
          <CampoForm
            rotulo="Nome da tabela"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="text"
                value={novoNomeTab}
                onChange={(e) => setNovoNomeTab(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Primeira coluna"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="text"
                value={novaColNome}
                onChange={(e) => setNovaColNome(e.target.value)}
                required={required}
              />
            )}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao type="button" variante="secundario" onClick={() => setDrawerNovaTab(false)}>
              Cancelar
            </Botao>
            <Botao type="submit">Criar tabela</Botao>
          </div>
        </form>
      </Drawer>

      <Drawer
        aberto={drawerColuna}
        titulo="Adicionar coluna"
        onFechar={() => setDrawerColuna(false)}
      >
        <form onSubmit={(e) => void adicionarColuna(e)} style={{ display: "grid", gap: 12 }}>
          <CampoForm
            rotulo="Nome da coluna"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="text"
                value={colNome}
                onChange={(e) => setColNome(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Tipo"
            renderControle={({ id }) => (
              <select
                id={id}
                value={colTipo}
                onChange={(e) => setColTipo(e.target.value as TipoColunaTabelaLivre)}
              >
                {TIPOS_COLUNA_TABELA_LIVRE.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            )}
          />
          {colTipo === "selecao" ? (
            <CampoForm
              rotulo="Opções (separadas por vírgula)"
              obrigatorio
              renderControle={({ id, required }) => (
                <input
                  id={id}
                  type="text"
                  value={colOpcoes}
                  onChange={(e) => setColOpcoes(e.target.value)}
                  required={required}
                />
              )}
            />
          ) : null}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao type="button" variante="secundario" onClick={() => setDrawerColuna(false)}>
              Cancelar
            </Botao>
            <Botao type="submit">Salvar coluna</Botao>
          </div>
        </form>
      </Drawer>

      <Drawer aberto={drawerLinha} titulo="Adicionar linha" onFechar={() => setDrawerLinha(false)}>
        {tabelaAtiva ? (
          <form onSubmit={(e) => void adicionarLinha(e)} style={{ display: "grid", gap: 12 }}>
            {tabelaAtiva.colunas_ativas.map((col) => (
              <CampoForm
                key={col.id}
                rotulo={col.nome}
                renderControle={({ id }) => (
                  <input
                    id={id}
                    type={col.tipo === "data" ? "date" : "text"}
                    value={valoresLinha[col.id] ?? ""}
                    onChange={(e) =>
                      setValoresLinha((ant) => ({ ...ant, [col.id]: e.target.value }))
                    }
                  />
                )}
              />
            ))}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <Botao type="button" variante="secundario" onClick={() => setDrawerLinha(false)}>
                Cancelar
              </Botao>
              <Botao type="submit">Inserir linha</Botao>
            </div>
          </form>
        ) : null}
      </Drawer>

      <Drawer
        aberto={drawerCsv}
        titulo="Importar CSV na tabela"
        onFechar={() => setDrawerCsv(false)}
      >
        <div style={{ display: "grid", gap: 12 }}>
          <CampoForm
            rotulo="Conteúdo CSV"
            obrigatorio
            renderControle={({ id, required }) => (
              <textarea
                id={id}
                rows={5}
                value={conteudoCsv}
                onChange={(e) => setConteudoCsv(e.target.value)}
                required={required}
              />
            )}
          />
          <Botao type="button" variante="secundario" onClick={() => void validarPreviaCsv()}>
            Validar prévia
          </Botao>

          {previaCsv ? (
            <div className="cartao" style={{ padding: 10, fontSize: 13 }}>
              <strong>
                Prévia: {previaCsv.validas} válida(s) e {previaCsv.rejeicoes.length} rejeição(ões)
                em {previaCsv.total_linhas} linha(s).
              </strong>
              {previaCsv.rejeicoes.length > 0 ? (
                <ul style={{ margin: "6px 0 0", paddingInlineStart: 18 }}>
                  {previaCsv.rejeicoes.map((r) => (
                    <li key={`${r.linha}-${r.motivo}`}>
                      Linha {r.linha}: {r.motivo}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao type="button" variante="secundario" onClick={() => setDrawerCsv(false)}>
              Cancelar
            </Botao>
            <Botao
              type="button"
              disabled={!previaCsv || previaCsv.validas === 0}
              onClick={() => void confirmarCsv()}
            >
              Confirmar importação
            </Botao>
          </div>
        </div>
      </Drawer>
    </div>
  );
}
