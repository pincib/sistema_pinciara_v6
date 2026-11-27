import { ENTIDADES_IMPORTACAO, type EntidadeImportacao } from "@pinciara/shared";
import { type ChangeEvent, type FormEvent, useState } from "react";
import { ErroApiCliente, type RespostaSessao, temPermissaoSessao } from "../api/cliente.js";
import {
  Botao,
  CampoForm,
  ConfirmacaoDialog,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../design/index.js";
import {
  criarLoteImportacaoApi,
  desfazerLoteImportacaoApi,
  gravarLoteImportacaoApi,
  type LoteImportacaoDto,
  type ResultadoValidacaoLoteDto,
  salvarMapeamentoImportacaoApi,
  validarLoteImportacaoApi,
} from "./cadastrosApi.js";

const CAMPOS_DESTINO: Record<EntidadeImportacao, readonly string[]> = {
  pessoa: ["nome", "tipo_pessoa", "cpf_cnpj", "telefone", "email", "papel_principal", "pendente"],
  imovel: [
    "codigo",
    "tipo_imovel",
    "logradouro",
    "numero",
    "complemento",
    "bairro",
    "cidade",
    "estado",
    "cep",
    "pretensao",
    "finalidade",
    "local_chaves",
    "campos.valor_venda",
    "campos.valor_locacao",
    "campos.valor_condominio",
    "campos.valor_iptu",
  ],
  lead: ["nome", "telefone", "email", "pretensao", "portal_origem"],
};

export function ImportacaoPage({ sessao }: { sessao: RespostaSessao }) {
  const { notificar } = useToast();
  const podeGerenciar = temPermissaoSessao(sessao, "cadastros", "gerenciar");

  const [entidade, setEntidade] = useState<EntidadeImportacao>("pessoa");
  const [nomeArquivo, setNomeArquivo] = useState("importacao.csv");
  const [conteudoCsv, setConteudoCsv] = useState("");
  const [lote, setLote] = useState<LoteImportacaoDto | null>(null);
  const [mapeamento, setMapeamento] = useState<Record<string, string>>({});
  const [validacao, setValidacao] = useState<ResultadoValidacaoLoteDto | null>(null);
  const [gravado, setGravado] = useState<{
    gravados: number;
    itens: Array<{ entidade: EntidadeImportacao; entidade_id: number; codigo?: string | null }>;
  } | null>(null);
  const [confirmarDesfazer, setConfirmarDesfazer] = useState(false);

  function aoEscolherArquivo(evento: ChangeEvent<HTMLInputElement>): void {
    const arq = evento.target.files?.[0];
    if (!arq) {
      return;
    }
    setNomeArquivo(arq.name);
    const reader = new FileReader();
    reader.onload = () => {
      setConteudoCsv(typeof reader.result === "string" ? reader.result : "");
    };
    reader.readAsText(arq, "utf-8");
  }

  async function enviarCsv(evento: FormEvent): Promise<void> {
    evento.preventDefault();
    try {
      const novoLote = await criarLoteImportacaoApi({
        entidade,
        nome_arquivo: nomeArquivo,
        conteudo_csv: conteudoCsv,
      });
      setLote(novoLote);
      setValidacao(null);
      setGravado(null);
      const iniciais: Record<string, string> = {};
      for (const col of novoLote.colunas) {
        const alvo = CAMPOS_DESTINO[entidade].find((c) => c === col.trim().toLowerCase());
        if (alvo) {
          iniciais[col] = alvo;
        }
      }
      setMapeamento(iniciais);
      notificar("sucesso", "Arquivo carregado. Faça o mapeamento das colunas.");
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao enviar CSV.");
    }
  }

  async function mapearEValidar(): Promise<void> {
    if (!lote) {
      return;
    }
    try {
      const limpo: Record<string, string> = {};
      for (const [k, v] of Object.entries(mapeamento)) {
        if (v) {
          limpo[k] = v;
        }
      }
      const atualizado = await salvarMapeamentoImportacaoApi(lote.uuid, limpo);
      setLote(atualizado);
      const resVal = await validarLoteImportacaoApi(lote.uuid);
      setValidacao(resVal);
      notificar(
        resVal.erros.length === 0 ? "sucesso" : "erro",
        `Validação prévia: ${resVal.validas} válida(s), ${resVal.erros.length} erro(s).`,
      );
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Falha na validação.");
    }
  }

  async function gravar(): Promise<void> {
    if (!lote) {
      return;
    }
    try {
      const res = await gravarLoteImportacaoApi(lote.uuid);
      setGravado({ gravados: res.criados, itens: res.itens });
      notificar("sucesso", `${res.criados} registro(s) importado(s).`);
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao gravar lote.");
    }
  }

  async function desfazer(): Promise<void> {
    if (!lote) {
      return;
    }
    try {
      const res = await desfazerLoteImportacaoApi(lote.uuid);
      setLote((prev) => (prev ? { ...prev, status: res.status } : prev));
      setGravado(null);
      notificar("sucesso", "Importação desfeita com sucesso.");
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Não foi possível desfazer.",
      );
    } finally {
      setConfirmarDesfazer(false);
    }
  }

  return (
    <section aria-labelledby="titulo-importacao">
      <h1 id="titulo-importacao" className="titulo-pagina" style={{ marginBottom: 16 }}>
        Importação CSV em etapas
      </h1>

      <section className="cartao" style={{ marginBottom: 16 }} aria-label="Etapa 1 - Upload CSV">
        <h2 className="titulo-pagina">1. Carregar arquivo CSV</h2>
        <form
          onSubmit={(e) => void enviarCsv(e)}
          style={{ display: "grid", gap: 12, maxWidth: 680 }}
        >
          <CampoForm
            rotulo="Entidade de destino"
            renderControle={({ id }) => (
              <select
                id={id}
                className="campo-input"
                value={entidade}
                onChange={(e) => setEntidade(e.target.value as EntidadeImportacao)}
              >
                {ENTIDADES_IMPORTACAO.map((ent) => (
                  <option key={ent} value={ent}>
                    {ent}
                  </option>
                ))}
              </select>
            )}
          />
          <CampoForm
            rotulo="Arquivo CSV"
            renderControle={({ id }) => (
              <input id={id} type="file" accept=".csv,text/csv" onChange={aoEscolherArquivo} />
            )}
          />
          <CampoForm
            rotulo="Conteúdo CSV"
            ajuda="Limite de 4 MB, separador vírgula ou ponto-e-vírgula."
            renderControle={({ id }) => (
              <textarea
                id={id}
                rows={4}
                className="campo-input"
                style={{ height: "auto", padding: "8px 10px" }}
                value={conteudoCsv}
                onChange={(e) => setConteudoCsv(e.target.value)}
              />
            )}
          />
          <div>
            <Botao type="submit" variante="primario">
              Enviar CSV
            </Botao>
          </div>
        </form>
      </section>

      {lote ? (
        <section className="cartao" style={{ marginBottom: 16 }} aria-label="Etapa 2 - Mapeamento">
          <div className="lista-cabecalho" style={{ marginBottom: 12 }}>
            <div>
              <h2 className="titulo-pagina" style={{ margin: 0 }}>
                2. Mapear colunas ({lote.total_linhas} linhas)
              </h2>
              <SeloStatus tom="info" texto={`Status: ${lote.status}`} />
            </div>
            <Botao variante="primario" onClick={() => void mapearEValidar()}>
              Salvar mapeamento e validar
            </Botao>
          </div>

          <div className="form-grade form-grade-2">
            {lote.colunas.map((col) => (
              <div key={col} className="campo-grupo">
                <label htmlFor={`map-${col}`} className="campo-rotulo">
                  Coluna: {col}
                </label>
                <select
                  id={`map-${col}`}
                  className="campo-input"
                  value={mapeamento[col] ?? ""}
                  onChange={(e) => setMapeamento((prev) => ({ ...prev, [col]: e.target.value }))}
                >
                  <option value="">Ignorar coluna</option>
                  {CAMPOS_DESTINO[lote.entidade].map((campo) => (
                    <option key={campo} value={campo}>
                      {campo}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {validacao ? (
        <section
          className="cartao"
          style={{ marginBottom: 16 }}
          aria-label="Etapa 3 - Validação prévia"
        >
          <div className="lista-cabecalho" style={{ marginBottom: 12 }}>
            <div>
              <h2 className="titulo-pagina" style={{ margin: 0 }}>
                3. Resultado da validação prévia
              </h2>
              <p className="texto-apoio">
                Válidas: {validacao.validas} de {validacao.total_linhas} | Erros:{" "}
                {validacao.erros.length}
              </p>
            </div>
            {validacao.validas > 0 && !gravado ? (
              <Botao variante="primario" onClick={() => void gravar()}>
                {validacao.erros.length > 0
                  ? `Gravar apenas válidas (${validacao.validas})`
                  : "Gravar lote"}
              </Botao>
            ) : null}
          </div>

          {validacao.erros.length > 0 ? (
            <TabelaDados
              legenda="Erros encontrados na validação"
              linhas={validacao.erros.flatMap((e) =>
                Object.entries(e.erros).map(([campo, mensagem]) => ({
                  linha: e.linha,
                  campo,
                  mensagem,
                })),
              )}
              obterId={(e) => `${e.linha}-${e.campo}`}
              colunas={[
                { chave: "linha", titulo: "Linha", numerica: true, renderizar: (e) => e.linha },
                { chave: "campo", titulo: "Campo", renderizar: (e) => e.campo },
                { chave: "mensagem", titulo: "Motivo", renderizar: (e) => e.mensagem },
              ]}
            />
          ) : null}
        </section>
      ) : null}

      {gravado ? (
        <section className="cartao" aria-label="Etapa 4 - Lote gravado">
          <div className="lista-cabecalho">
            <div>
              <h2 className="titulo-pagina" style={{ margin: 0 }}>
                4. Importação concluída ({gravado.gravados} gravado(s))
              </h2>
            </div>
            {podeGerenciar ? (
              <Botao variante="perigo" onClick={() => setConfirmarDesfazer(true)}>
                Desfazer lote
              </Botao>
            ) : null}
          </div>
        </section>
      ) : null}

      <ConfirmacaoDialog
        aberto={confirmarDesfazer}
        titulo="Desfazer importação"
        mensagem="Remover os registros gravados por este lote (permitido se nenhum foi alterado depois)?"
        destrutiva
        onConfirmar={() => void desfazer()}
        onCancelar={() => setConfirmarDesfazer(false)}
      />
    </section>
  );
}
