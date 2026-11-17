import { relative } from "node:path";
import { executarBackupLocal } from "./backup-lib.ts";

const caminhoOpcional = process.argv[2]?.trim();

const resultado = await executarBackupLocal(
  caminhoOpcional ? { caminhoArquivo: caminhoOpcional } : undefined,
);

const caminhoRelativo = relative(process.cwd(), resultado.caminhoArquivo);
console.log(`Backup gerado em ${caminhoRelativo} (${resultado.tamanhoBytes} bytes).`);
