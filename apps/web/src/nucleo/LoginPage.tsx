import { LoginSchema } from "@pinciara/shared";
import { Moon, Sun } from "lucide-react";
import { type FormEvent, useState } from "react";
import { ErroApiCliente, type RespostaSessao } from "../api/cliente.js";
import { Botao, CampoForm } from "../design/index.js";
import { useTema } from "../design/tema.js";
import { fazerLoginApi } from "./nucleoApi.js";

export interface LoginPageProps {
  onAutenticado: (sessao: RespostaSessao) => void;
}

export function LoginPage({ onAutenticado }: LoginPageProps) {
  const { efetivo, alternar } = useTema();
  const ehEscuro = efetivo === "dark";

  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function aoSubmeter(evento: FormEvent<HTMLFormElement>): Promise<void> {
    evento.preventDefault();
    setErroGeral(null);

    const parsed = LoginSchema.safeParse({ email, senha });
    if (!parsed.success) {
      setErroGeral("Informe um e-mail válido e sua senha.");
      return;
    }

    setEnviando(true);
    try {
      const sessao = await fazerLoginApi(parsed.data.email, parsed.data.senha);
      onAutenticado(sessao);
    } catch (causa) {
      if (causa instanceof ErroApiCliente && (causa.status === 401 || causa.status === 403)) {
        setErroGeral("E-mail ou senha inválidos.");
      } else {
        setErroGeral("Não foi possível concluir o acesso agora. Tente novamente.");
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Ir para o conteúdo
      </a>

      <header className="topbar">
        <span className="topbar-marca">Plataforma Pinciara v6</span>

        <button type="button" className="btn-nav" onClick={alternar} aria-pressed={ehEscuro}>
          {ehEscuro ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
          <span>{ehEscuro ? "Tema escuro" : "Tema claro"}</span>
        </button>
      </header>

      <main id="main-content" className="login-palco">
        <section className="login-cartao" aria-labelledby="titulo-login">
          <h1 id="titulo-login" className="titulo-pagina">
            Acessar Plataforma Pinciara v6
          </h1>
          <p className="texto-apoio" style={{ marginBottom: 16 }}>
            Uso interno da equipe Pinciara. Informe suas credenciais corporativas.
          </p>

          {erroGeral ? (
            <div className="faixa faixa-erro" role="alert" style={{ marginBottom: 14 }}>
              {erroGeral}
            </div>
          ) : null}

          <form onSubmit={(e) => void aoSubmeter(e)} noValidate>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <CampoForm
                rotulo="E-mail"
                obrigatorio
                renderControle={({ id, ariaDescribedBy, ariaInvalid, required }) => (
                  <input
                    id={id}
                    type="email"
                    autoComplete="username"
                    className="campo-input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    aria-describedby={ariaDescribedBy}
                    aria-invalid={ariaInvalid}
                    required={required}
                  />
                )}
              />

              <CampoForm
                rotulo="Senha"
                obrigatorio
                renderControle={({ id, ariaDescribedBy, ariaInvalid, required }) => (
                  <input
                    id={id}
                    type="password"
                    autoComplete="current-password"
                    className="campo-input"
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    aria-describedby={ariaDescribedBy}
                    aria-invalid={ariaInvalid}
                    required={required}
                  />
                )}
              />

              <Botao type="submit" variante="primario" disabled={enviando}>
                {enviando ? "Entrando..." : "Entrar"}
              </Botao>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}
