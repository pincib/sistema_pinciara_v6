import {
  AtualizarUsuarioSchema,
  CriarUsuarioSchema,
  PERFIS,
  type PerfilUsuario,
} from "@pinciara/shared";
import { Copy, KeyRound, Plus } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import {
  Botao,
  CampoForm,
  ConfirmacaoDialog,
  Drawer,
  EstadoTela,
  FormSecao,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../../design/index.js";
import {
  alternarStatusUsuarioApi,
  atualizarUsuarioApi,
  criarUsuarioApi,
  gerarSenhaTemporariaApi,
  listarUsuariosApi,
  type UsuarioAdminDto,
} from "../nucleoApi.js";

export function AdminUsuariosTab() {
  const { notificar } = useToast();
  const [usuarios, setUsuarios] = useState<UsuarioAdminDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [drawerAberto, setDrawerAberto] = useState(false);
  const [editando, setEditando] = useState<UsuarioAdminDto | null>(null);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [telefone, setTelefone] = useState("");
  const [perfil, setPerfil] = useState<PerfilUsuario>("comercial");
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState<string | null>(null);

  const [senhaGerada, setSenhaGerada] = useState<{ usuario: string; senha: string } | null>(null);
  const [confirmacao, setConfirmacao] = useState<{
    tipo: "status" | "senha";
    usuario: UsuarioAdminDto;
  } | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      setUsuarios(await listarUsuariosApi());
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao listar usuários.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  function abrirNovo(): void {
    setEditando(null);
    setNome("");
    setEmail("");
    setTelefone("");
    setPerfil("comercial");
    setErroForm(null);
    setDrawerAberto(true);
  }

  function abrirEditar(u: UsuarioAdminDto): void {
    setEditando(u);
    setNome(u.nome);
    setEmail(u.email);
    setTelefone(u.telefone ?? "");
    setPerfil(u.perfil);
    setErroForm(null);
    setDrawerAberto(true);
  }

  async function aoSalvar(evento: FormEvent): Promise<void> {
    evento.preventDefault();
    setErroForm(null);
    setSalvando(true);
    try {
      if (editando) {
        const parsed = AtualizarUsuarioSchema.safeParse({
          nome,
          telefone: telefone.trim() || null,
          perfil,
        });
        if (!parsed.success) {
          setErroForm(parsed.error.issues[0]?.message ?? "Dados inválidos.");
          return;
        }
        const atualizado = await atualizarUsuarioApi(editando.id, parsed.data);
        setUsuarios((prev) => prev.map((u) => (u.id === atualizado.id ? atualizado : u)));
        notificar("sucesso", "Usuário atualizado.");
        setDrawerAberto(false);
      } else {
        const parsed = CriarUsuarioSchema.safeParse({
          nome,
          email,
          telefone: telefone.trim() || undefined,
          perfil,
        });
        if (!parsed.success) {
          setErroForm(parsed.error.issues[0]?.message ?? "Dados inválidos.");
          return;
        }
        const criado = await criarUsuarioApi(parsed.data);
        setUsuarios((prev) => [...prev, criado.usuario]);
        setSenhaGerada({ usuario: criado.usuario.nome, senha: criado.senhaTemporaria });
        notificar("sucesso", "Usuário criado com senha temporária.");
        setDrawerAberto(false);
      }
    } catch (causa) {
      setErroForm(causa instanceof ErroApiCliente ? causa.message : "Falha ao salvar usuário.");
    } finally {
      setSalvando(false);
    }
  }

  async function executarConfirmacao(): Promise<void> {
    if (!confirmacao) {
      return;
    }
    try {
      if (confirmacao.tipo === "status") {
        const atualizado = await alternarStatusUsuarioApi(
          confirmacao.usuario.id,
          !confirmacao.usuario.ativo,
        );
        setUsuarios((prev) => prev.map((u) => (u.id === atualizado.id ? atualizado : u)));
        notificar("sucesso", atualizado.ativo ? "Usuário ativado." : "Usuário desativado.");
      } else {
        const res = await gerarSenhaTemporariaApi(confirmacao.usuario.id);
        setSenhaGerada({ usuario: confirmacao.usuario.nome, senha: res.senhaTemporaria });
        notificar("sucesso", "Nova senha temporária gerada.");
      }
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Falha na operação.");
    } finally {
      setConfirmacao(null);
    }
  }

  async function copiarSenha(): Promise<void> {
    if (!senhaGerada) {
      return;
    }
    try {
      await navigator.clipboard?.writeText(senhaGerada.senha);
      notificar("info", "Senha copiada para a área de transferência.");
    } catch {
      notificar("info", "Selecione e copie a senha manualmente.");
    }
  }

  if (carregando) {
    return <EstadoTela estado="carregando" titulo="Carregando usuários..." />;
  }
  if (erro) {
    return <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />;
  }

  return (
    <section aria-label="Gestão de usuários">
      <div className="lista-cabecalho" style={{ marginBottom: 12 }}>
        <h2 className="titulo-pagina" style={{ margin: 0 }}>
          Usuários
        </h2>
        <Botao
          variante="primario"
          icone={<Plus size={16} aria-hidden="true" />}
          onClick={abrirNovo}
        >
          Novo usuário
        </Botao>
      </div>

      {senhaGerada ? (
        <section className="admin-faixa-senha" aria-label="Senha temporária gerada">
          <div>
            <strong>Senha temporária para {senhaGerada.usuario}: </strong>
            <code className="admin-codigo-senha">{senhaGerada.senha}</code>
            <p className="texto-apoio" style={{ margin: "4px 0 0" }}>
              Envie em canal seguro. O usuário deverá alterá-la no primeiro acesso.
            </p>
          </div>
          <div className="lista-acoes">
            <Botao
              variante="secundario"
              tamanho="sm"
              icone={<Copy size={14} aria-hidden="true" />}
              onClick={() => void copiarSenha()}
            >
              Copiar
            </Botao>
            <Botao variante="fantasma" tamanho="sm" onClick={() => setSenhaGerada(null)}>
              Fechar aviso
            </Botao>
          </div>
        </section>
      ) : null}

      {usuarios.length === 0 ? (
        <EstadoTela
          estado="vazio"
          titulo="Ainda não há usuários cadastrados"
          descricao="Cadastre o primeiro usuário para definir perfis e permissões."
          acao={
            <Botao variante="secundario" onClick={abrirNovo}>
              Cadastrar usuário
            </Botao>
          }
        />
      ) : (
        <TabelaDados
          legenda="Lista de usuários do sistema"
          linhas={usuarios}
          obterId={(u) => u.id}
          colunas={[
            { chave: "nome", titulo: "Nome", renderizar: (u) => u.nome },
            { chave: "email", titulo: "E-mail", renderizar: (u) => u.email },
            { chave: "perfil", titulo: "Perfil", renderizar: (u) => u.perfil },
            {
              chave: "ativo",
              titulo: "Situação",
              renderizar: (u) => (
                <SeloStatus tom={u.ativo ? "ok" : "neutro"} texto={u.ativo ? "Ativo" : "Inativo"} />
              ),
            },
            {
              chave: "acoes",
              titulo: "Ações",
              renderizar: (u) => (
                <div className="lista-acoes">
                  <Botao tamanho="sm" onClick={() => abrirEditar(u)}>
                    Editar
                  </Botao>
                  <Botao
                    tamanho="sm"
                    variante={u.ativo ? "perigo" : "secundario"}
                    onClick={() => setConfirmacao({ tipo: "status", usuario: u })}
                  >
                    {u.ativo ? "Desativar" : "Ativar"}
                  </Botao>
                  <Botao
                    tamanho="sm"
                    icone={<KeyRound size={14} aria-hidden="true" />}
                    onClick={() => setConfirmacao({ tipo: "senha", usuario: u })}
                  >
                    Resetar senha
                  </Botao>
                </div>
              ),
            },
          ]}
        />
      )}

      <Drawer
        aberto={drawerAberto}
        titulo={editando ? "Editar usuário" : "Novo usuário"}
        onFechar={() => setDrawerAberto(false)}
      >
        {erroForm ? (
          <div className="faixa faixa-erro" role="alert" style={{ marginBottom: 12 }}>
            {erroForm}
          </div>
        ) : null}

        <form onSubmit={(e) => void aoSalvar(e)} noValidate>
          <FormSecao titulo="Dados do usuário" colunas={1}>
            <CampoForm
              rotulo="Nome"
              obrigatorio
              renderControle={({ id, ariaInvalid, required }) => (
                <input
                  id={id}
                  type="text"
                  className="campo-input"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  aria-invalid={ariaInvalid}
                  required={required}
                />
              )}
            />

            {!editando ? (
              <CampoForm
                rotulo="E-mail"
                obrigatorio
                renderControle={({ id, ariaInvalid, required }) => (
                  <input
                    id={id}
                    type="email"
                    className="campo-input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    aria-invalid={ariaInvalid}
                    required={required}
                  />
                )}
              />
            ) : null}

            <CampoForm
              rotulo="Telefone"
              renderControle={({ id }) => (
                <input
                  id={id}
                  type="tel"
                  className="campo-input"
                  value={telefone}
                  onChange={(e) => setTelefone(e.target.value)}
                />
              )}
            />

            <CampoForm
              rotulo="Perfil"
              obrigatorio
              renderControle={({ id }) => (
                <select
                  id={id}
                  className="campo-input"
                  value={perfil}
                  onChange={(e) => setPerfil(e.target.value as PerfilUsuario)}
                >
                  {PERFIS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              )}
            />
          </FormSecao>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
            <Botao variante="secundario" onClick={() => setDrawerAberto(false)}>
              Cancelar
            </Botao>
            <Botao type="submit" variante="primario" disabled={salvando}>
              {editando ? "Salvar usuário" : "Criar usuário"}
            </Botao>
          </div>
        </form>
      </Drawer>

      <ConfirmacaoDialog
        aberto={Boolean(confirmacao)}
        titulo={
          confirmacao?.tipo === "senha"
            ? "Gerar nova senha temporária"
            : confirmacao?.usuario.ativo
              ? "Desativar usuário"
              : "Ativar usuário"
        }
        mensagem={
          confirmacao?.tipo === "senha"
            ? `Gerar uma nova senha temporária para ${confirmacao.usuario.nome}? As sessões anteriores serão encerradas.`
            : confirmacao?.usuario.ativo
              ? `Desativar ${confirmacao.usuario.nome}? As sessões abertas desse usuário serão revogadas.`
              : `Reativar ${confirmacao?.usuario.nome ?? ""}?`
        }
        destrutiva={confirmacao?.tipo === "status" && confirmacao.usuario.ativo}
        onConfirmar={() => void executarConfirmacao()}
        onCancelar={() => setConfirmacao(null)}
      />
    </section>
  );
}
