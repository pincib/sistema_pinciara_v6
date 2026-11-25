import { perfilTemAcessoTotal } from "@pinciara/shared";
import { useState } from "react";
import type { RespostaSessao } from "../api/cliente.js";
import { BarraAbas, EstadoTela } from "../design/index.js";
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
  { id: "listas", rotulo: "Listas e cadastros" },
  { id: "lixeira", rotulo: "Lixeira" },
  { id: "integracoes", rotulo: "Integrações" },
] as const;

type IdAbaAdmin = (typeof ABAS_ADMIN)[number]["id"];

export function AdminPage({ sessao }: { sessao: RespostaSessao }) {
  const [abaAtiva, setAbaAtiva] = useState<IdAbaAdmin>("usuarios");

  if (!perfilTemAcessoTotal(sessao.usuario.perfil, "nucleo")) {
    return (
      <EstadoTela
        estado="sem_permissao"
        titulo="Permissão insuficiente"
        explicacao="Seu perfil não tem acesso à administração do sistema."
      />
    );
  }

  return (
    <section aria-labelledby="titulo-admin-pagina">
      <header className="mb-16">
        <h1 id="titulo-admin-pagina" className="titulo-pagina">
          Administração
        </h1>
      </header>

      <BarraAbas
        abas={ABAS_ADMIN}
        ativa={abaAtiva}
        rotulo="Seções de administração"
        onMudar={setAbaAtiva}
        idPrefixo="tab-admin"
      />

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
