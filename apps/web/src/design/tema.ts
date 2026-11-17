import { useCallback, useEffect, useState } from "react";

export type TemaEscolha = "light" | "dark" | null;
export type TemaEfetivo = "light" | "dark";

const CHAVE_STORAGE = "pinciara:tema";

export function lerTemaSalvo(): TemaEscolha {
  try {
    const salvo = window.localStorage.getItem(CHAVE_STORAGE);
    if (salvo === "light" || salvo === "dark") {
      return salvo;
    }
    return null;
  } catch {
    return null;
  }
}

function salvarTema(escolha: TemaEscolha): void {
  try {
    if (escolha === null) {
      window.localStorage.removeItem(CHAVE_STORAGE);
    } else {
      window.localStorage.setItem(CHAVE_STORAGE, escolha);
    }
  } catch {
    // Armazenamento pode estar bloqueado no navegador; aplica só na sessão atual.
  }
}

export function sistemaPrefereEscuro(): boolean {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

export function resolverTemaEfetivo(escolha: TemaEscolha, sistemaEscuro: boolean): TemaEfetivo {
  if (escolha === "light" || escolha === "dark") {
    return escolha;
  }
  return sistemaEscuro ? "dark" : "light";
}

export function aplicarTemaNoDocumento(escolha: TemaEscolha): void {
  const root = document.documentElement;
  if (escolha === null) {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = escolha;
  }

  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", escolha ?? "light dark");
  }
}

export function calcularProximaEscolhaTema(
  escolhaAtual: TemaEscolha,
  sistemaEscuro: boolean,
): TemaEscolha {
  const efetivoAtual = resolverTemaEfetivo(escolhaAtual, sistemaEscuro);
  const alvo: TemaEfetivo = efetivoAtual === "dark" ? "light" : "dark";
  const temaDoSistema: TemaEfetivo = sistemaEscuro ? "dark" : "light";
  return alvo === temaDoSistema ? null : alvo;
}

export function useTema(): {
  escolha: TemaEscolha;
  efetivo: TemaEfetivo;
  alternar: () => void;
} {
  const [escolha, setEscolha] = useState<TemaEscolha>(() => lerTemaSalvo());
  const [sistemaEscuro, setSistemaEscuro] = useState<boolean>(() => sistemaPrefereEscuro());

  useEffect(() => {
    aplicarTemaNoDocumento(escolha);
  }, [escolha]);

  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    const aoMudarSistema = (evento: MediaQueryListEvent) => {
      setSistemaEscuro(evento.matches);
    };
    media?.addEventListener?.("change", aoMudarSistema);

    const aoMudarStorage = (evento: StorageEvent) => {
      if (evento.key === CHAVE_STORAGE) {
        setEscolha(lerTemaSalvo());
      }
    };
    window.addEventListener("storage", aoMudarStorage);

    return () => {
      media?.removeEventListener?.("change", aoMudarSistema);
      window.removeEventListener("storage", aoMudarStorage);
    };
  }, []);

  const alternar = useCallback(() => {
    const sistemaAtual = sistemaPrefereEscuro();
    setSistemaEscuro(sistemaAtual);
    setEscolha((atual) => {
      const proxima = calcularProximaEscolhaTema(atual, sistemaAtual);
      salvarTema(proxima);
      return proxima;
    });
  }, []);

  return {
    escolha,
    efetivo: resolverTemaEfetivo(escolha, sistemaEscuro),
    alternar,
  };
}
