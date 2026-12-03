import { type ChangeEvent, useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../api/cliente.js";
import { Botao, EstadoTela, TabelaDados, useToast } from "../design/index.js";
import {
  type AnexoResumo,
  baixarAnexoApi,
  enviarAnexoApi,
  listarAnexosEntidadeApi,
} from "./cadastrosApi.js";

function mensagemErro(causa: unknown, padrao: string): string {
  return causa instanceof ErroApiCliente || causa instanceof Error ? causa.message : padrao;
}

export function AnexosImovelAba({
  imovelId,
  podeEscrever,
}: {
  imovelId: number;
  podeEscrever: boolean;
}) {
  const { notificar } = useToast();
  const [anexos, setAnexos] = useState<AnexoResumo[] | null>(null);
  const [enviando, setEnviando] = useState(false);

  const carregar = useCallback(async () => {
    try {
      setAnexos(await listarAnexosEntidadeApi("imovel", imovelId));
    } catch {
      setAnexos([]);
    }
  }, [imovelId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function aoEscolher(evento: ChangeEvent<HTMLInputElement>): Promise<void> {
    const arquivos = Array.from(evento.target.files ?? []);
    evento.target.value = "";
    if (arquivos.length === 0) {
      return;
    }
    setEnviando(true);
    let enviados = 0;
    for (const arquivo of arquivos) {
      try {
        await enviarAnexoApi("imovel", imovelId, arquivo);
        enviados++;
      } catch (causa) {
        notificar("erro", mensagemErro(causa, `Falha ao enviar ${arquivo.name}.`));
      }
    }
    setEnviando(false);
    if (enviados > 0) {
      notificar("sucesso", `${enviados} arquivo(s) anexado(s).`);
    }
    await carregar();
  }

  async function baixar(anexo: AnexoResumo): Promise<void> {
    try {
      await baixarAnexoApi(anexo);
    } catch (causa) {
      notificar("erro", mensagemErro(causa, "Falha ao baixar o anexo."));
    }
  }

  return (
    <div>
      {podeEscrever ? (
        <div style={{ margin: "12px 0" }}>
          <label htmlFor="anexos-imovel-arquivos" className="texto-apoio">
            Anexar fotos ou documentos (JPG, PNG, PDF, DOCX, XLSX — até 10 MB cada)
          </label>{" "}
          <input
            id="anexos-imovel-arquivos"
            type="file"
            multiple
            accept=".jpg,.jpeg,.png,.pdf,.docx,.xlsx"
            disabled={enviando}
            onChange={(e) => void aoEscolher(e)}
          />
          {enviando ? <span className="texto-apoio"> Enviando...</span> : null}
        </div>
      ) : null}

      {anexos === null ? (
        <EstadoTela estado="carregando" titulo="Carregando anexos..." />
      ) : anexos.length === 0 ? (
        <EstadoTela estado="vazio" titulo="Nenhum anexo neste imóvel" />
      ) : (
        <TabelaDados
          legenda="Anexos do imóvel"
          linhas={anexos}
          obterId={(a) => a.id}
          colunas={[
            { chave: "nome", titulo: "Arquivo", renderizar: (a) => a.nome_original },
            { chave: "categoria", titulo: "Categoria", renderizar: (a) => a.categoria },
            {
              chave: "acoes",
              titulo: "Ações",
              renderizar: (a) =>
                a.status === "disponivel" ? (
                  <Botao onClick={() => void baixar(a)}>Baixar</Botao>
                ) : (
                  a.status
                ),
            },
          ]}
        />
      )}
    </div>
  );
}
