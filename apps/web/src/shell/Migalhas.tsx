import { Link } from "react-router";

export interface ItemMigalha {
  texto: string;
  para?: string;
}

export function Migalhas({ itens }: { itens: ItemMigalha[] }) {
  if (itens.length === 0) {
    return null;
  }

  return (
    <nav aria-label="Localização" className="shell-migalhas">
      <ol className="shell-migalhas-lista">
        {itens.map((item, indice) => {
          const ehUltimo = indice === itens.length - 1;
          return (
            <li key={item.para ?? item.texto} className="shell-migalhas-item">
              {ehUltimo || !item.para ? (
                <span aria-current={ehUltimo ? "page" : undefined}>{item.texto}</span>
              ) : (
                <Link className="shell-migalhas-link" to={item.para}>
                  {item.texto}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
