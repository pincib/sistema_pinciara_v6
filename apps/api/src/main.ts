import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { criarAplicacaoNest } from "./app.factory.js";
import { registrarLog } from "./shared-kernel/logger.js";

const caminhoEnv = resolve(process.cwd(), ".env");
if (existsSync(caminhoEnv) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(caminhoEnv);
}

const porta = Number.parseInt(process.env.DEV_PORTA_API ?? "3001", 10);
const app = await criarAplicacaoNest();
await app.listen(porta);
registrarLog({
  nivel: "info",
  mensagem: "api_iniciada",
  detalhe: { porta },
});
