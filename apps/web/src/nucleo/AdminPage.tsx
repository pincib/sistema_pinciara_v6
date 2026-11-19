import { type KeyboardEvent, useRef, useState } from "react";
import type { RespostaSessao } from "../api/cliente.js";
import { EstadoTela } from "../design/index.js";
import { IntegracoesPainel } from "../integracoes/IntegracoesPage.js";
import { AdminAuditoriaTab } from "./admin/AdminAuditoriaTab.js";
import { AdminCamposTab } from "./admin/AdminCamposTab.js";
import { AdminListasCadastrosTab } from "./admin/AdminListasCadastrosTab.js";
import { AdminLixeiraTab } from "./admin/AdminLixeiraTab.js";
import { AdminModulosTab } from "./admin/AdminModulosTab.js";
import { AdminPermissoesTab } from "./admin/AdminPermissoesTab.js";
import { AdminUsuariosTab } from "./admin/AdminUsuariosTab.js";

const ABAS_ADMIN = [
  { id: "usuarios", rotulo: "Usuários" },
  { id: "permissoes", rotulo: "Permissões" },
  { id: "modulos", rotulo: "Módulos" },
  { id: "auditoria", rotulo: "Auditoria" },
  { id: "campos", rotulo: "Campos personalizados" },
  { id: "listas", rotulo: "Listas e Cadastros" },
  { id: "lixeira", rotulo: "Lixeira" },
  { id: "integracoes", rotulo: "Integrações" },
] as const;

type IdAbaAdmin = (typeof ABAS_ADMIN)[number]["id"];

export function AdminPage({ sessao }: { sessao: RespostaSessao }) {
  const [abaAtiva, setAbaAtiva] = useState<IdAbaAdmin>("usuarios");
  const tabsRef = useRef<Array<HTMLButtonElement | null>>([]);

  if (sessao.usuario.perfil !== "gestor") {
    return (
      <EstadoTela
        estado="sem_permissao"
        titulo="Acesso restrito a gestores"
        explicacao="Apenas usuários com perfil gestor podem acessar a administração do sistema."
      />
    );
  }

  function aoTeclarTab(evento: KeyboardEvent<HTMLButtonElement>, indice: number): void {
    if (evento.key === "ArrowRight") {
      evento.preventDefault();
      const prox = (indice + 1) % ABAS_ADMIN.length;
      const aba = ABAS_ADMIN[prox];
      if (aba) {
        setAbaAtiva(aba.id);
        tabsRef.current[prox]?.focus();
      }
    } else if (evento.key === "ArrowLeft") {
      evento.preventDefault();
      const ant = (indice - 1 + ABAS_ADMIN.length) % ABAS_ADMIN.length;
      const aba = ABAS_ADMIN[ant];
      if (aba) {
        setAbaAtiva(aba.id);
        tabsRef.current[ant]?.focus();
      }
    }
  }

  return (
    <section aria-labelledby="titulo-admin-pagina">
      <header style={{ marginBottom: 16 }}>
        <h1 id="titulo-admin-pagina" className="titulo-pagina">
          Administração
        </h1>
        <p className="texto-apoio">
          Usuários, permissões por perfil, módulos ativos, auditoria, listas e lixeira.
        </p>
      </header>

      <div role="tablist" aria-label="Seções de administração" className="admin-tabs">
        {ABAS_ADMIN.map((aba, indice) => {
          const selecionada = abaAtiva === aba.id;
          return (
            <button
              key={aba.id}
              ref={(el) => {
                tabsRef.current[indice] = el;
              }}
              type="button"
              role="tab"
              id={`tab-admin-${aba.id}`}
              aria-selected={selecionada}
              aria-controls={`painel-admin-${aba.id}`}
              tabIndex={selecionada ? 0 : -1}
              className="admin-tab-btn"
              onClick={() => setAbaAtiva(aba.id)}
              onKeyDown={(e) => aoTeclarTab(e, indice)}
            >
              {aba.rotulo}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`painel-admin-${abaAtiva}`}
        aria-labelledby={`tab-admin-${abaAtiva}`}
      >
        {abaAtiva === "usuarios" ? <AdminUsuariosTab /> : null}
        {abaAtiva === "permissoes" ? <AdminPermissoesTab /> : null}
        {abaAtiva === "modulos" ? <AdminModulosTab /> : null}
        {abaAtiva === "auditoria" ? <AdminAuditoriaTab /> : null}
        {abaAtiva === "campos" ? <AdminCamposTab /> : null}
        {abaAtiva === "listas" ? <AdminListasCadastrosTab /> : null}
        {abaAtiva === "lixeira" ? <AdminLixeiraTab /> : null}
        {abaAtiva === "integracoes" ? <IntegracoesPainel /> : null}
      </div>
    </section>
  );
}
