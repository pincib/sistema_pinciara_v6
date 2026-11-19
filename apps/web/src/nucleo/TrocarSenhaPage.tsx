import { TrocarSenhaSchema } from "@pinciara/shared";
import { LogOut, Moon, Sun } from "lucide-react";
import { type FormEvent, useState } from "react";
import { ErroApiCliente, fazerLogout, type RespostaSessao } from "../api/cliente.js";
import { Botao, CampoForm, FaixaPendencia, useToast } from "../design/index.js";
import { useTema } from "../design/tema.js";
import { trocarSenhaApi } from "./nucleoApi.js";

export interface TrocarSenhaPageProps {
  sessao: RespostaSessao;
  ocultarCabecalho?: boolean;
  onConcluido: () => void;
  onLogout: () => void;
}

export function TrocarSenhaPage({
  sessao,
  ocultarCabecalho = false,
  onConcluido,
  onLogout,
}: TrocarSenhaPageProps) {
  const { efetivo, alternar } = useTema();
  const { notificar } = useToast();
  const ehEscuro = efetivo === "dark";

  const [senhaAtual, setSenhaAtual] = useState("");
  const [senhaNova, setSenhaNova] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [errosCampos, setErrosCampos] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  async function aoSubmeter(evento: FormEvent<HTMLFormElement>): Promise<void> {
    evento.preventDefault();
    setErroGeral(null);
    setErrosCampos({});

    const parsed = TrocarSenhaSchema.safeParse({ senhaAtual, senhaNova });
    const proximosErros: Record<string, string> = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const chave = String(issue.path[0] ?? "geral");
        proximosErros[chave] = issue.message;
      }
    }
    if (senhaNova !== confirmacao) {
      proximosErros.confirmacao = "A confirmação não confere com a nova senha.";
    }
    if (Object.keys(proximosErros).length > 0) {
      setErrosCampos(proximosErros);
      return;
    }

    setSalvando(true);
    try {
      await trocarSenhaApi(senhaAtual, senhaNova);
      notificar("sucesso", "Senha atualizada com sucesso.");
      onConcluido();
    } catch (causa) {
      setErroGeral(
        causa instanceof ErroApiCliente
          ? causa.message
          : "Não foi possível atualizar a senha agora.",
      );
    } finally {
      setSalvando(false);
    }
  }

  async function aoSair(): Promise<void> {
    try {
      await fazerLogout();
    } finally {
      onLogout();
    }
  }

  const formulario = (
    <section className="login-cartao" aria-labelledby="titulo-troca-senha">
      <h1 id="titulo-troca-senha" className="titulo-pagina">
        {sessao.usuario.trocar_senha ? "Troca obrigatória de senha" : "Alterar senha"}
      </h1>

      {sessao.usuario.trocar_senha ? (
        <div style={{ margin: "12px 0" }}>
          <FaixaPendencia mensagem="Você entrou com uma senha temporária. Defina uma senha pessoal para liberar o sistema." />
        </div>
      ) : null}

      {erroGeral ? (
        <div className="faixa faixa-erro" role="alert" style={{ marginBottom: 14 }}>
          {erroGeral}
        </div>
      ) : null}

      <form onSubmit={(e) => void aoSubmeter(e)} noValidate>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <CampoForm
            rotulo="Senha atual"
            obrigatorio
            erro={errosCampos.senhaAtual}
            renderControle={({ id, ariaDescribedBy, ariaInvalid, required }) => (
              <input
                id={id}
                type="password"
                autoComplete="current-password"
                className="campo-input"
                value={senhaAtual}
                onChange={(e) => setSenhaAtual(e.target.value)}
                aria-describedby={ariaDescribedBy}
                aria-invalid={ariaInvalid}
                required={required}
              />
            )}
          />

          <CampoForm
            rotulo="Nova senha"
            obrigatorio
            ajuda="Mínimo de 8 caracteres."
            erro={errosCampos.senhaNova}
            renderControle={({ id, ariaDescribedBy, ariaInvalid, required }) => (
              <input
                id={id}
                type="password"
                autoComplete="new-password"
                className="campo-input"
                value={senhaNova}
                onChange={(e) => setSenhaNova(e.target.value)}
                aria-describedby={ariaDescribedBy}
                aria-invalid={ariaInvalid}
                required={required}
              />
            )}
          />

          <CampoForm
            rotulo="Confirmar nova senha"
            obrigatorio
            erro={errosCampos.confirmacao}
            renderControle={({ id, ariaDescribedBy, ariaInvalid, required }) => (
              <input
                id={id}
                type="password"
                autoComplete="new-password"
                className="campo-input"
                value={confirmacao}
                onChange={(e) => setConfirmacao(e.target.value)}
                aria-describedby={ariaDescribedBy}
                aria-invalid={ariaInvalid}
                required={required}
              />
            )}
          />

          <Botao type="submit" variante="primario" disabled={salvando}>
            {salvando ? "Salvando..." : "Salvar nova senha"}
          </Botao>
        </div>
      </form>
    </section>
  );

  if (ocultarCabecalho) {
    return <div className="login-palco">{formulario}</div>;
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Ir para o conteúdo
      </a>

      <header className="topbar">
        <span className="topbar-marca">Plataforma Pinciara v6</span>

        <div className="shell-topbar-controles">
          <span className="shell-usuario">{sessao.usuario.nome}</span>
          <button type="button" className="btn-nav" onClick={alternar} aria-pressed={ehEscuro}>
            {ehEscuro ? (
              <Sun size={16} aria-hidden="true" />
            ) : (
              <Moon size={16} aria-hidden="true" />
            )}
            <span>{ehEscuro ? "Tema escuro" : "Tema claro"}</span>
          </button>
          <button type="button" className="btn-nav" onClick={() => void aoSair()}>
            <LogOut size={16} aria-hidden="true" />
            <span>Sair</span>
          </button>
        </div>
      </header>

      <main id="main-content" className="login-palco">
        {formulario}
      </main>
    </div>
  );
}
