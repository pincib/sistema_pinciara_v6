import { useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import {
  Botao,
  ConfirmacaoDialog,
  EstadoTela,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../../design/index.js";
import { alternarModuloApi, type EstadoModuloDto, listarModulosApi } from "../nucleoApi.js";

export function AdminModulosTab() {
  const { notificar } = useToast();
  const [modulos, setModulos] = useState<EstadoModuloDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [moduloConfirmado, setModuloConfirmado] = useState<EstadoModuloDto | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      setModulos(await listarModulosApi());
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar módulos.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function alternar(mod: EstadoModuloDto, ativar: boolean): Promise<void> {
    try {
      await alternarModuloApi(mod.nome, ativar);
      setModulos((prev) => prev.map((m) => (m.nome === mod.nome ? { ...m, ativo: ativar } : m)));
      notificar("sucesso", `Módulo ${mod.nome} ${ativar ? "ativado" : "desativado"}.`);
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Falha ao alterar módulo.",
      );
    } finally {
      setModuloConfirmado(null);
    }
  }

  if (carregando) {
    return <EstadoTela estado="carregando" titulo="Carregando módulos..." />;
  }
  if (erro) {
    return <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />;
  }

  return (
    <section aria-label="Módulos ativos">
      <div className="lista-cabecalho" style={{ marginBottom: 12 }}>
        <div>
          <h2 className="titulo-pagina" style={{ margin: 0 }}>
            Módulos ativos
          </h2>
          <p className="texto-apoio">
            Desligar um módulo oculta o menu e bloqueia o acesso às telas até ser reativado.
          </p>
        </div>
      </div>

      {modulos.length === 0 ? (
        <EstadoTela estado="vazio" titulo="Nenhum módulo registrado" />
      ) : (
        <TabelaDados
          legenda="Módulos registrados no sistema"
          linhas={modulos}
          obterId={(m) => m.nome}
          colunas={[
            { chave: "nome", titulo: "Módulo", renderizar: (m) => m.nome },
            {
              chave: "dep",
              titulo: "Dependências",
              renderizar: (m) => (m.dependeDe.length > 0 ? m.dependeDe.join(", ") : "Nenhuma"),
            },
            {
              chave: "ativo",
              titulo: "Estado",
              renderizar: (m) => (
                <SeloStatus
                  tom={m.ativo ? "ok" : "neutro"}
                  texto={m.ativo ? "Ativo" : "Desligado"}
                />
              ),
            },
            {
              chave: "acao",
              titulo: "Ação",
              renderizar: (m) =>
                m.nome === "nucleo" ? (
                  <span className="texto-apoio">Obrigatório</span>
                ) : m.ativo ? (
                  <Botao
                    tamanho="sm"
                    variante="perigo"
                    aria-label={`Desativar ${m.nome}`}
                    onClick={() => setModuloConfirmado(m)}
                  >
                    Desativar
                  </Botao>
                ) : (
                  <Botao
                    tamanho="sm"
                    variante="secundario"
                    aria-label={`Ativar ${m.nome}`}
                    onClick={() => void alternar(m, true)}
                  >
                    Ativar
                  </Botao>
                ),
            },
          ]}
        />
      )}

      <ConfirmacaoDialog
        aberto={Boolean(moduloConfirmado)}
        titulo="Desativar módulo"
        mensagem={`Desativar o módulo "${moduloConfirmado?.nome ?? ""}"? Usuários verão aviso de módulo desligado.`}
        destrutiva
        onConfirmar={() => {
          if (moduloConfirmado) {
            void alternar(moduloConfirmado, false);
          }
        }}
        onCancelar={() => setModuloConfirmado(null)}
      />
    </section>
  );
}
