import { executarRestauracaoLocal } from "./backup-lib.ts";

const args = process.argv.slice(2);
const forcar = args.includes("--forcar");
const arquivo = args.find((item) => !item.startsWith("--"));

if (!arquivo) {
  console.error("Uso: pnpm restaurar <caminho-do-arquivo.dump> [--forcar]");
  process.exit(1);
}

await executarRestauracaoLocal({
  caminhoArquivo: arquivo,
  forcar,
});

console.log(`Restauração concluída a partir de ${arquivo}.`);
