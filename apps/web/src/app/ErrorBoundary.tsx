import { Component, type ErrorInfo, type ReactNode } from "react";
import { EstadoTela } from "../design/index.js";

interface Props {
  children: ReactNode;
}

interface State {
  temErro: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { temErro: false };

  static getDerivedStateFromError(): State {
    return { temErro: true };
  }

  override componentDidCatch(_erro: Error, _info: ErrorInfo): void {
    // Evita vazar stack traces ou estado interno na interface.
  }

  override render(): ReactNode {
    if (this.state.temErro) {
      return (
        <main className="p-24">
          <EstadoTela
            estado="erro"
            titulo="Algo deu errado"
            mensagem="Ocorreu um erro inesperado ao renderizar esta tela."
            onTentarNovamente={() => {
              this.setState({ temErro: false });
              window.location.reload();
            }}
          />
        </main>
      );
    }
    return this.props.children;
  }
}
