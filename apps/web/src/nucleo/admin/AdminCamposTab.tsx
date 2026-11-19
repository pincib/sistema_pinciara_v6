import {
  AtualizarCampoPersonalizadoSchema,
  CriarCampoPersonalizadoSchema,
  TIPOS_CAMPO_PERSONALIZADO,
  TIPOS_REGISTRO_CAMPO,
  type TipoCampoPersonalizado,
  type TipoRegistroCampo,
} from "@pinciara/shared";
import { Plus } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import {
  Botao,
  CampoForm,
  Drawer,
  EstadoTela,
  FormSecao,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../../design/index.js";
import {
  atualizarCampoPersonalizadoApi,
  type CampoPersonalizadoDto,
  criarCampoPersonalizadoApi,
  listarCamposPersonalizadosApi,
} from "../nucleoApi.js";

export function AdminCamposTab() {
  const { notificar } = useToast();
  const [tipoFiltro, setTipoFiltro] = useState<TipoRegistroCampo | "">("");
  const [campos, setCampos] = useState<CampoPersonalizadoDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [drawerAberto, setDrawerAberto] = useState(false);
  const [editando, setEditando] = useState<CampoPersonalizadoDto | null>(null);
  const [tipoRegistro, setTipoRegistro] = useState<TipoRegistroCampo>("imovel");
  const [chave, setChave] = useState("");
  const [rotulo, setRotulo] = useState("");
  const [tipoCampo, setTipoCampo] = useState<TipoCampoPersonalizado>("texto");
  const [opcoesTexto, setOpcoesTexto] = useState("");
  const [obrigatorio, setObrigatorio] = useState(false);
  const [ativo, setAtivo] = useState(true);
  const [erroForm, setErroForm] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      setCampos(await listarCamposPersonalizadosApi(tipoFiltro || undefined));
    } catch (causa) {
      setErro(
        causa instanceof ErroApiCliente ? causa.message : "Erro ao listar campos personalizados.",
      );
    } finally {
      setCarregando(false);
    }
  }, [tipoFiltro]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  function abrirNovo(): void {
    setEditando(null);
    setTipoRegistro(tipoFiltro || "imovel");
    setChave("");
    setRotulo("");
    setTipoCampo("texto");
    setOpcoesTexto("");
    setObrigatorio(false);
    setAtivo(true);
    setErroForm(null);
    setDrawerAberto(true);
  }

  function abrirEditar(c: CampoPersonalizadoDto): void {
    setEditando(c);
    setTipoRegistro(c.tipo_registro);
    setChave(c.chave);
    setRotulo(c.rotulo);
    setTipoCampo(c.tipo_campo);
    setOpcoesTexto((c.opcoes ?? []).join(", "));
    setObrigatorio(c.obrigatorio);
    setAtivo(c.ativo);
    setErroForm(null);
    setDrawerAberto(true);
  }

  async function aoSalvar(evento: FormEvent): Promise<void> {
    evento.preventDefault();
    setErroForm(null);
    const opcoes =
      tipoCampo === "selecao"
        ? opcoesTexto
            .split(/[\n,]/)
            .map((s) => s.trim())
            .filter(Boolean)
        : null;

    setSalvando(true);
    try {
      if (editando) {
        const parsed = AtualizarCampoPersonalizadoSchema.safeParse({
          rotulo,
          tipo_campo: tipoCampo,
          opcoes,
          obrigatorio,
          ativo,
        });
        if (!parsed.success) {
          setErroForm(parsed.error.issues[0]?.message ?? "Dados inválidos.");
          return;
        }
        const atualizado = await atualizarCampoPersonalizadoApi(editando.id, parsed.data);
        setCampos((prev) => prev.map((c) => (c.id === atualizado.id ? atualizado : c)));
        notificar("sucesso", "Campo atualizado.");
        setDrawerAberto(false);
      } else {
        const parsed = CriarCampoPersonalizadoSchema.safeParse({
          tipo_registro: tipoRegistro,
          chave,
          rotulo,
          tipo_campo: tipoCampo,
          opcoes,
          obrigatorio,
        });
        if (!parsed.success) {
          setErroForm(parsed.error.issues[0]?.message ?? "Dados inválidos.");
          return;
        }
        const criado = await criarCampoPersonalizadoApi(parsed.data);
        setCampos((prev) => [...prev, criado]);
        notificar("sucesso", "Campo personalizado criado.");
        setDrawerAberto(false);
      }
    } catch (causa) {
      setErroForm(causa instanceof ErroApiCliente ? causa.message : "Falha ao salvar campo.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section aria-label="Campos personalizados">
      <div className="lista-cabecalho" style={{ marginBottom: 12 }}>
        <div className="admin-filtros-linha" style={{ marginBottom: 0 }}>
          <div className="campo-grupo">
            <label htmlFor="campo-filtro-entidade" className="campo-rotulo">
              Tipo de registro
            </label>
            <select
              id="campo-filtro-entidade"
              className="campo-input"
              value={tipoFiltro}
              onChange={(e) => setTipoFiltro(e.target.value as TipoRegistroCampo | "")}
            >
              <option value="">Todos</option>
              {TIPOS_REGISTRO_CAMPO.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        <Botao
          variante="primario"
          icone={<Plus size={16} aria-hidden="true" />}
          onClick={abrirNovo}
        >
          Novo campo
        </Botao>
      </div>

      {carregando ? (
        <EstadoTela estado="carregando" titulo="Carregando campos personalizados..." />
      ) : erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
      ) : campos.length === 0 ? (
        <EstadoTela estado="vazio" titulo="Nenhum campo personalizado cadastrado" />
      ) : (
        <TabelaDados
          legenda="Definições de campos personalizados"
          linhas={campos}
          obterId={(c) => c.id}
          colunas={[
            { chave: "entidade", titulo: "Registro", renderizar: (c) => c.tipo_registro },
            { chave: "chave", titulo: "Chave", renderizar: (c) => <code>{c.chave}</code> },
            { chave: "rotulo", titulo: "Rótulo", renderizar: (c) => c.rotulo },
            { chave: "tipo", titulo: "Tipo", renderizar: (c) => c.tipo_campo },
            {
              chave: "obrig",
              titulo: "Obrigatório",
              renderizar: (c) => (c.obrigatorio ? "Sim" : "Não"),
            },
            {
              chave: "ativo",
              titulo: "Estado",
              renderizar: (c) => (
                <SeloStatus tom={c.ativo ? "ok" : "neutro"} texto={c.ativo ? "Ativo" : "Inativo"} />
              ),
            },
            {
              chave: "acoes",
              titulo: "Ações",
              renderizar: (c) => (
                <Botao tamanho="sm" onClick={() => abrirEditar(c)}>
                  Editar
                </Botao>
              ),
            },
          ]}
        />
      )}

      <Drawer
        aberto={drawerAberto}
        titulo={editando ? "Editar campo personalizado" : "Novo campo personalizado"}
        onFechar={() => setDrawerAberto(false)}
      >
        {erroForm ? (
          <div className="faixa faixa-erro" role="alert" style={{ marginBottom: 12 }}>
            {erroForm}
          </div>
        ) : null}

        <form onSubmit={(e) => void aoSalvar(e)} noValidate>
          <FormSecao titulo="Definição" colunas={1}>
            {!editando ? (
              <>
                <CampoForm
                  rotulo="Tipo de registro"
                  obrigatorio
                  renderControle={({ id }) => (
                    <select
                      id={id}
                      className="campo-input"
                      value={tipoRegistro}
                      onChange={(e) => setTipoRegistro(e.target.value as TipoRegistroCampo)}
                    >
                      {TIPOS_REGISTRO_CAMPO.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  )}
                />
                <CampoForm
                  rotulo="Chave"
                  obrigatorio
                  ajuda="Minúsculas, números e _ (ex.: vista_mar)"
                  renderControle={({ id, required }) => (
                    <input
                      id={id}
                      type="text"
                      className="campo-input"
                      value={chave}
                      onChange={(e) => setChave(e.target.value)}
                      required={required}
                    />
                  )}
                />
              </>
            ) : null}

            <CampoForm
              rotulo="Rótulo"
              obrigatorio
              renderControle={({ id, required }) => (
                <input
                  id={id}
                  type="text"
                  className="campo-input"
                  value={rotulo}
                  onChange={(e) => setRotulo(e.target.value)}
                  required={required}
                />
              )}
            />

            <CampoForm
              rotulo="Tipo de campo"
              obrigatorio
              renderControle={({ id }) => (
                <select
                  id={id}
                  className="campo-input"
                  value={tipoCampo}
                  onChange={(e) => setTipoCampo(e.target.value as TipoCampoPersonalizado)}
                >
                  {TIPOS_CAMPO_PERSONALIZADO.map((tc) => (
                    <option key={tc} value={tc}>
                      {tc}
                    </option>
                  ))}
                </select>
              )}
            />

            {tipoCampo === "selecao" ? (
              <CampoForm
                rotulo="Opções"
                obrigatorio
                ajuda="Separe por vírgula ou quebra de linha"
                renderControle={({ id, required }) => (
                  <textarea
                    id={id}
                    rows={3}
                    className="campo-input"
                    style={{ height: "auto", padding: "8px 10px" }}
                    value={opcoesTexto}
                    onChange={(e) => setOpcoesTexto(e.target.value)}
                    required={required}
                  />
                )}
              />
            ) : null}

            <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={obrigatorio}
                onChange={(e) => setObrigatorio(e.target.checked)}
              />
              <span>Campo obrigatório</span>
            </label>

            {editando ? (
              <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <input
                  type="checkbox"
                  checked={ativo}
                  onChange={(e) => setAtivo(e.target.checked)}
                />
                <span>Ativo</span>
              </label>
            ) : null}
          </FormSecao>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
            <Botao variante="secundario" onClick={() => setDrawerAberto(false)}>
              Cancelar
            </Botao>
            <Botao type="submit" variante="primario" disabled={salvando}>
              Salvar campo
            </Botao>
          </div>
        </form>
      </Drawer>
    </section>
  );
}
