import "./design/tokens.css";
import "./design/base.css";
import "./design/design-system.css";
import "./shell/shell.css";
import "./nucleo/nucleo.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App.js";

const raiz = document.getElementById("root");
if (raiz) {
  createRoot(raiz).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
