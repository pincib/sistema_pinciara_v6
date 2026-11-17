import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { criarPrimeiroGestorComEnv } from "../apps/api/src/nucleo/usuarios/criar-gestor.ts";

const forcar = process.argv.includes("--forcar");
const rl = createInterface({ input: stdin, output: stdout });

try {
  const nome = await rl.question("Nome do gestor: ");
  const email = await rl.question("E-mail do gestor: ");
  const senha = await rl.question("Senha (mín. 8 caracteres): ");
  const gestor = await criarPrimeiroGestorComEnv({ nome, email, senha }, { forcar });
  console.log(`Gestor criado com id=${gestor.id} (${gestor.email}).`);
} finally {
  rl.close();
}
