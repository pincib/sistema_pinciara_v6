import {
  FORMATOS_ARQUIVO_BANCARIO,
  type FormatoArquivoBancario,
  formatarReais,
  STATUS_CONCILIACAO_ITEM,
  type StatusConciliacaoItem,
} from "@pinciara/shared";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import {
  ErroApiCliente,
  type RespostaSessao,
  requisitarApi,
  temPermissaoSessao,
} from "../api/cliente.js";
import { formatarDataHoraPtBr, formatarDataPtBr } from "../design/formatadores.js";
import {
  Botao,
  CampoForm,
  Drawer,
  EstadoTela,
  FaixaPendencia,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../design/index.js";

interface ArquivoBancarioDto {
  id: number;
  nome_arquivo: string;
  formato: FormatoArquivoBancario;
  total_linhas: number;
  candidatas_baixa: number;
  ignoradas: number;
  criado_em: string;
}

interface ConciliacaoItemDto {
  id: number;
  arquivo_id: number;
  nome_arquivo: string;
  formato: FormatoArquivoBancario;
  linha_numero: number;
  tipo_ocorrencia: string;
  nosso_numero: string | null;
  seu_numero: string | null;
  documento_ref: string | null;
  data_ocorrencia: string | null;
  data_credito: string | null;
  valor_centavos: string;
  status: StatusConciliacaoItem;
  cobranca_id: number | null;
  cobranca_competencia: string | null;
  baixa_id: number | null;
  motivo_classificacao: string | null;
  justificativa_resolucao: string | null;
  resolvido_em: string | null;
  criado_em: string;
}

function tomConciliacao(status: StatusConciliacaoItem) {
  switch (status) {
    case "liquidado":
    case "resolvido":
      return "ok" as const;
    case "divergente":
      return "erro" as const;
    case "duplicado":
    case "nao_localizado":
      return "aviso" as const;
    case "ignorado":
      return "neutro" as const;
  }
}

export function ConciliacaoPage({ sessao }: { sessao: RespostaSessao }) {
  const { notificar } = useToast();
  const podeEscrever = temPermissaoSessao(sessao, "conciliacao", "escrever");

  const [arquivos, setArquivos] = useState<ArquivoBancarioDto[]>([]);
  const [itens, setItens] = useState<ConciliacaoItemDto[]>([]);
  const [arquivoFiltro, setArquivoFiltro] = useState("");
  const [statusFiltro, setStatusFiltro] = useState<StatusConciliacaoItem | "">("");
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [drawerEnvio, setDrawerEnvio] = useState(false);
  const [nomeArquivo, setNomeArquivo] = useState("");
  const [formato, setFormato] = useState<FormatoArquivoBancario | "">("");
  const [conteudo, setConteudo] = useState("");
  const [enviando, setEnviando] = useState(false);

  const [resolverAlvo, setResolverAlvo] = useState<ConciliacaoItemDto | null>(null);
  const [justificativa, setJustificativa] = useState("");
  const [erroResolucao, setErroResolucao] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const sp = new URLSearchParams({ pagina: "1", limite: "50" });
      if (arquivoFiltro) {
        sp.set("arquivoId", arquivoFiltro);
      }
      if (statusFiltro) {
        sp.set("status", statusFiltro);
      }
      const [arqs, its] = await Promise.all([
        requisitarApi<{ dados: ArquivoBancarioDto[] }>("/conciliacao/arquivos"),
        requisitarApi<{ dados: ConciliacaoItemDto[]; total: number }>(
          `/conciliacao/itens?${sp.toString()}`,
        ),
      ]);
      setArquivos(arqs.dados);
      setItens(its.dados);
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar conciliação.");
    } finally {
      setCarregando(false);
    }
  }, [arquivoFiltro, statusFiltro]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function aoEscolherArquivoLocal(file: File | undefined) {
    if (!file) {
      return;
    }
    setNomeArquivo(file.name);
    const txt = await file.text();
    setConteudo(txt);
  }

  async function processarArquivo(e: FormEvent) {
    e.preventDefault();
    if (!nomeArquivo.trim() || conteudo.trim().length < 10) {
      notificar("erro", "Informe um arquivo CNAB/OFX com conteúdo válido.");
      return;
    }
    setEnviando(true);
    try {
      const res = await requisitarApi<{
        arquivo: ArquivoBancarioDto;
        itens: unknown[];
      }>("/conciliacao/arquivos", {
        metodo: "POST",
        corpo: {
          nome_arquivo: nomeArquivo.trim(),
          ...(formato ? { formato } : {}),
          conteudo,
        },
      });
      notificar(
        "sucesso",
        `Arquivo ${res.arquivo.nome_arquivo} (${res.arquivo.formato.toUpperCase()}) processado.`,
      );
      setDrawerEnvio(false);
      setNomeArquivo("");
      setConteudo("");
      setFormato("");
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Falha ao processar arquivo bancário.",
      );
    } finally {
      setEnviando(false);
    }
  }

  async function confirmarResolucao(e: FormEvent) {
    e.preventDefault();
    if (!resolverAlvo) {
      return;
    }
    if (justificativa.trim().length < 5) {
      setErroResolucao("Justificativa deve ter pelo menos 5 caracteres.");
      return;
    }
    setErroResolucao(null);
    try {
      await requisitarApi(`/conciliacao/itens/${resolverAlvo.id}/resolver`, {
        metodo: "POST",
        corpo: { justificativa: justificativa.trim() },
      });
      notificar("sucesso", "Divergência marcada como resolvida na auditoria.");
      setResolverAlvo(null);
      setJustificativa("");
      await carregar();
    } catch (causa) {
      setErroResolucao(causa instanceof ErroApiCliente ? causa.message : "Erro ao resolver item.");
    }
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <header className="pagina-cabecalho">
        <div>
          <h1 className="pagina-titulo">Conciliação bancária</h1>
          <p className="pagina-subtitulo">
            Leitura local de arquivos de retorno CNAB 240, CNAB 400 e OFX, sem conexão bancária
            direta.
          </p>
        </div>
        {podeEscrever ? (
          <Botao onClick={() => setDrawerEnvio(true)}>Enviar arquivo CNAB/OFX</Botao>
        ) : null}
      </header>

      <FaixaPendencia mensagem="Conciliação por upload manual de retorno bancário. Resolver uma divergência registra justificativa obrigatória sem movimentar saldo automaticamente." />

      <div
        className="cartao"
        style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}
      >
        <CampoForm
          rotulo="Arquivo importado"
          renderControle={({ id }) => (
            <select
              id={id}
              value={arquivoFiltro}
              onChange={(e) => setArquivoFiltro(e.target.value)}
            >
              <option value="">Todos os arquivos</option>
              {arquivos.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nome_arquivo} ({a.formato.toUpperCase()})
                </option>
              ))}
            </select>
          )}
        />
        <CampoForm
          rotulo="Classificação"
          renderControle={({ id }) => (
            <select
              id={id}
              value={statusFiltro}
              onChange={(e) => setStatusFiltro(e.target.value as StatusConciliacaoItem | "")}
            >
              <option value="">Todas</option>
              {STATUS_CONCILIACAO_ITEM.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          )}
        />
      </div>

      {carregando ? (
        <EstadoTela estado="carregando" titulo="Carregando conciliação..." />
      ) : erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
      ) : (
        <div style={{ display: "grid", gap: 16 }}>
          {arquivos.length > 0 ? (
            <TabelaDados
              legenda="Arquivos bancários processados"
              linhas={arquivos}
              obterId={(a) => a.id}
              colunas={[
                { chave: "nome", titulo: "Arquivo", renderizar: (a) => a.nome_arquivo },
                {
                  chave: "fmt",
                  titulo: "Formato",
                  renderizar: (a) => a.formato.toUpperCase(),
                },
                {
                  chave: "linhas",
                  titulo: "Linhas",
                  numerica: true,
                  renderizar: (a) => a.total_linhas,
                },
                {
                  chave: "cand",
                  titulo: "Candidatas à baixa",
                  numerica: true,
                  renderizar: (a) => a.candidatas_baixa,
                },
                {
                  chave: "ig",
                  titulo: "Ignoradas",
                  numerica: true,
                  renderizar: (a) => a.ignoradas,
                },
                {
                  chave: "data",
                  titulo: "Importado em",
                  renderizar: (a) => formatarDataHoraPtBr(a.criado_em),
                },
              ]}
            />
          ) : null}

          {itens.length === 0 ? (
            <EstadoTela
              estado="vazio"
              titulo="Ainda não há itens de conciliação"
              descricao="Envie um arquivo CNAB 240, CNAB 400 ou OFX para classificar ocorrências."
              acao={
                podeEscrever ? (
                  <Botao variante="secundario" onClick={() => setDrawerEnvio(true)}>
                    Enviar arquivo
                  </Botao>
                ) : undefined
              }
            />
          ) : (
            <TabelaDados
              legenda="Itens classificados do retorno bancário"
              linhas={itens}
              obterId={(i) => i.id}
              colunas={[
                { chave: "arq", titulo: "Arquivo", renderizar: (i) => i.nome_arquivo },
                {
                  chave: "linha",
                  titulo: "Linha",
                  numerica: true,
                  renderizar: (i) => i.linha_numero,
                },
                {
                  chave: "ref",
                  titulo: "Referência",
                  renderizar: (i) => i.seu_numero ?? i.nosso_numero ?? i.documento_ref ?? "-",
                },
                {
                  chave: "dt",
                  titulo: "Ocorrência",
                  renderizar: (i) =>
                    i.data_ocorrencia ? formatarDataPtBr(i.data_ocorrencia) : "-",
                },
                {
                  chave: "val",
                  titulo: "Valor",
                  numerica: true,
                  renderizar: (i) => formatarReais(BigInt(i.valor_centavos)),
                },
                {
                  chave: "st",
                  titulo: "Classificação",
                  renderizar: (i) => <SeloStatus tom={tomConciliacao(i.status)} texto={i.status} />,
                },
                {
                  chave: "motivo",
                  titulo: "Motivo / Resolução",
                  renderizar: (i) => i.justificativa_resolucao ?? i.motivo_classificacao ?? "-",
                },
                {
                  chave: "acoes",
                  titulo: "Ações",
                  renderizar: (i) =>
                    podeEscrever &&
                    (i.status === "nao_localizado" ||
                      i.status === "divergente" ||
                      i.status === "duplicado") ? (
                      <Botao
                        tamanho="sm"
                        variante="secundario"
                        onClick={() => {
                          setResolverAlvo(i);
                          setJustificativa("");
                          setErroResolucao(null);
                        }}
                      >
                        Resolver
                      </Botao>
                    ) : (
                      "-"
                    ),
                },
              ]}
            />
          )}
        </div>
      )}

      <Drawer
        aberto={drawerEnvio}
        titulo="Enviar arquivo CNAB / OFX"
        onFechar={() => setDrawerEnvio(false)}
      >
        <form onSubmit={(e) => void processarArquivo(e)} style={{ display: "grid", gap: 12 }}>
          <CampoForm
            rotulo="Selecionar arquivo (.ret, .cnab, .ofx)"
            renderControle={({ id }) => (
              <input
                id={id}
                type="file"
                accept=".ret,.txt,.cnab,.ofx"
                onChange={(e) => void aoEscolherArquivoLocal(e.target.files?.[0])}
              />
            )}
          />
          <CampoForm
            rotulo="Nome do arquivo"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="text"
                value={nomeArquivo}
                onChange={(e) => setNomeArquivo(e.target.value)}
                placeholder="retorno.ofx"
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Formato"
            ajuda="Opcional: detectado automaticamente se deixado em branco."
            renderControle={({ id }) => (
              <select
                id={id}
                value={formato}
                onChange={(e) => setFormato(e.target.value as FormatoArquivoBancario | "")}
              >
                <option value="">Detectar automaticamente</option>
                {FORMATOS_ARQUIVO_BANCARIO.map((f) => (
                  <option key={f} value={f}>
                    {f.toUpperCase()}
                  </option>
                ))}
              </select>
            )}
          />
          <CampoForm
            rotulo="Conteúdo do arquivo"
            obrigatorio
            renderControle={({ id, required }) => (
              <textarea
                id={id}
                rows={6}
                value={conteudo}
                onChange={(e) => setConteudo(e.target.value)}
                required={required}
              />
            )}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao type="button" variante="secundario" onClick={() => setDrawerEnvio(false)}>
              Cancelar
            </Botao>
            <Botao type="submit" disabled={enviando}>
              Processar arquivo
            </Botao>
          </div>
        </form>
      </Drawer>

      <Drawer
        aberto={resolverAlvo !== null}
        titulo="Resolver ocorrência de conciliação"
        onFechar={() => setResolverAlvo(null)}
      >
        {resolverAlvo ? (
          <form onSubmit={(e) => void confirmarResolucao(e)} style={{ display: "grid", gap: 12 }}>
            <p style={{ margin: 0, fontSize: 13 }}>
              Item #{resolverAlvo.id} ({resolverAlvo.status}):{" "}
              {formatarReais(BigInt(resolverAlvo.valor_centavos))}
            </p>
            <CampoForm
              rotulo="Justificativa da resolução"
              obrigatorio
              ajuda="Obrigatória para auditoria (mínimo 5 caracteres)."
              erro={erroResolucao ?? undefined}
              renderControle={({ id, ariaDescribedBy, ariaInvalid, required }) => (
                <textarea
                  id={id}
                  aria-describedby={ariaDescribedBy}
                  aria-invalid={ariaInvalid}
                  rows={3}
                  value={justificativa}
                  onChange={(e) => setJustificativa(e.target.value)}
                  required={required}
                />
              )}
            />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <Botao type="button" variante="secundario" onClick={() => setResolverAlvo(null)}>
                Cancelar
              </Botao>
              <Botao type="submit">Confirmar resolução</Botao>
            </div>
          </form>
        ) : null}
      </Drawer>
    </div>
  );
}
