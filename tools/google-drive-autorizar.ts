// Autoriza uma conta Google comum (Gmail) a guardar os anexos e cria a pasta no Drive.
// Uso: node tools/google-drive-autorizar.ts <client_id> <client_secret>
// Veja docs/google-drive-anexos.md.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

const [clientId, clientSecret] = process.argv.slice(2);
if (!clientId || !clientSecret) {
  console.error("Uso: node tools/google-drive-autorizar.ts <client_id> <client_secret>");
  process.exit(1);
}

const servidor = createServer();
await new Promise<void>((ok) => servidor.listen(0, "127.0.0.1", ok));
const redirectUri = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;

const urlAuth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
urlAuth.search = new URLSearchParams({
  client_id: clientId,
  redirect_uri: redirectUri,
  response_type: "code",
  // drive.file: o sistema só enxerga os arquivos e a pasta que ele mesmo criou.
  scope: "https://www.googleapis.com/auth/drive.file",
  access_type: "offline",
  prompt: "consent",
}).toString();

console.log(
  "\nAbra este endereço no navegador e autorize com a conta que vai guardar os anexos:\n",
);
console.log(urlAuth.toString(), "\n");

const codigo = await new Promise<string>((ok, falha) => {
  servidor.on("request", (req, res) => {
    const params = new URL(req.url ?? "/", redirectUri).searchParams;
    const c = params.get("code");
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(c ? "Autorizado. Pode fechar esta aba e voltar ao terminal." : "Autorização negada.");
    servidor.close();
    if (c) {
      ok(c);
    } else {
      falha(new Error(params.get("error") ?? "sem código"));
    }
  });
});

const resToken = await fetch("https://oauth2.googleapis.com/token", {
  method: "POST",
  body: new URLSearchParams({
    code: codigo,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  }),
});
const token = (await resToken.json()) as { access_token?: string; refresh_token?: string };
if (!token.access_token || !token.refresh_token) {
  console.error("Falha ao obter o token:", token);
  process.exit(1);
}

const resPasta = await fetch("https://www.googleapis.com/drive/v3/files?fields=id", {
  method: "POST",
  headers: { Authorization: `Bearer ${token.access_token}`, "Content-Type": "application/json" },
  body: JSON.stringify({
    name: "Pinciara - Anexos",
    mimeType: "application/vnd.google-apps.folder",
  }),
});
const pasta = (await resPasta.json()) as { id?: string };
if (!pasta.id) {
  console.error("Falha ao criar a pasta no Drive:", pasta);
  process.exit(1);
}

const credencial = Buffer.from(
  JSON.stringify({
    type: "authorized_user",
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: token.refresh_token,
  }),
).toString("base64");

console.log("Pronto! Pasta 'Pinciara - Anexos' criada no seu Drive.");
console.log("Copie as duas linhas abaixo para o .env (e para as variáveis da Vercel).");
console.log("Elas dão acesso ao Drive: não compartilhe nem faça commit.\n");
console.log(`GOOGLE_DRIVE_PASTA_ID=${pasta.id}`);
console.log(`GOOGLE_CREDENCIAL=${credencial}\n`);
