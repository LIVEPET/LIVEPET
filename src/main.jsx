import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { initVersionChecker } from "./services/versionChecker";

// Inicia verificação contínua de novas versões e deploys no Render
initVersionChecker();

// Saiu versão nova enquanto a aba estava aberta: recarrega uma vez para
// buscar os arquivos novos (no máximo 1 vez por minuto, para não repetir).
window.addEventListener("vite:preloadError", () => {
  try {
    const key = "livepet_chunk_reload_at";
    if (Date.now() - Number(localStorage.getItem(key) || 0) < 60_000) return;
    localStorage.setItem(key, String(Date.now()));
  } catch {
    return;
  }
  window.location.reload();
});

createRoot(document.getElementById("root")).render(<App />);