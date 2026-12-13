/**
 * LIVEPET - Gerenciador de Versão e Atualizações em Produção (Render)
 * Detecta novos deploys (front-end e back-end), limpa caches obsoletos
 * e força o download da versão mais recente, sem tirar a pessoa da conta.
 */

const KEY_FRONTEND_BUILD = "livepet_frontend_build_id";
const KEY_BACKEND_DEPLOY = "livepet_backend_deploy_id";
const KEY_LAST_UPDATE_TIME = "livepet_last_forced_reload_at";

/**
 * Executa a limpeza de cache e recarrega a página no mesmo endereço,
 * forçando o navegador a baixar os arquivos mais recentes do Render.
 * A pessoa continua na conta: o login não é apagado aqui. Se o servidor
 * deixar de aceitar a sessão, a própria chamada à API encerra o acesso.
 */
export async function performHardUpdate(reason = "nova_versao", { navigate } = {}) {
  console.warn(`[LivePet VersionChecker] Atualização detectada (${reason}). Limpando caches e forçando reload...`);

  // 1. Limpa dados temporários da aba que possam gerar inconsistências
  try {
    sessionStorage.clear();
  } catch (e) {
    console.error(e);
  }

  // 2. Limpa CacheStorage (Service Worker e HTTP Caches do navegador)
  if (typeof window !== "undefined" && "caches" in window) {
    try {
      const cacheNames = await window.caches.keys();
      await Promise.all(cacheNames.map((name) => window.caches.delete(name)));
    } catch (e) {
      console.warn("Aviso ao limpar CacheStorage:", e);
    }
  }

  // 3. Desregistra Service Workers se houver
  if (typeof window !== "undefined" && "serviceWorker" in navigator) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const reg of registrations) {
        await reg.unregister();
      }
    } catch (e) {
      console.warn("Aviso ao desregistrar Service Worker:", e);
    }
  }

  // 4. Registra o horário da última recarga forçada
  localStorage.setItem(KEY_LAST_UPDATE_TIME, String(Date.now()));

  // 5. Força o navegador a buscar a versão mais recente contornando qualquer cache
  const url = buildReloadUrl(window.location, Date.now());
  if (navigate) navigate(url);
  else window.location.replace(url);
}

/**
 * Monta o endereço da recarga mantendo os parâmetros que já estavam na página
 * (ex.: o código do cartão do pet), trocando só os de controle de versão.
 */
export function buildReloadUrl(location, timestamp) {
  const params = new URLSearchParams(location.search || "");
  params.set("v", String(timestamp));
  params.set("reload", "deploy");
  // Sempre um caminho dentro do próprio site (uma barra só no começo).
  const path = `/${String(location.pathname || "").replace(/^[/\\]+/, "")}`;
  return `${path}?${params.toString()}${location.hash || ""}`;
}

/**
 * Verifica se a versão do build do front-end mudou em relação à salva no localStorage
 */
export function checkFrontendBuild() {
  if (typeof window === "undefined") return false;

  const currentBuild = typeof __APP_BUILD_ID__ !== "undefined" ? __APP_BUILD_ID__ : null;
  if (!currentBuild) return false;

  const storedBuild = localStorage.getItem(KEY_FRONTEND_BUILD);

  // Primeira execução na máquina do usuário
  if (!storedBuild) {
    localStorage.setItem(KEY_FRONTEND_BUILD, currentBuild);
    return false;
  }

  // Se o build atual for diferente do armazenado, houve deploy no Render!
  if (storedBuild !== currentBuild) {
    localStorage.setItem(KEY_FRONTEND_BUILD, currentBuild);
    performHardUpdate("frontend_deploy");
    return true;
  }

  return false;
}

/**
 * Compara o deploy ID do backend recebido via cabeçalho HTTP ou pelo endpoint /version
 */
export function handleBackendDeployId(deployId) {
  if (!deployId || typeof window === "undefined") return;

  const storedDeploy = localStorage.getItem(KEY_BACKEND_DEPLOY);

  if (!storedDeploy) {
    localStorage.setItem(KEY_BACKEND_DEPLOY, deployId);
    return;
  }

  if (storedDeploy !== deployId) {
    localStorage.setItem(KEY_BACKEND_DEPLOY, deployId);
    performHardUpdate("backend_deploy");
  }
}

/**
 * Consulta o backend para checar se uma nova versão foi implantada no Render
 */
export async function checkBackendDeploy(apiUrl) {
  if (typeof window === "undefined") return;

  try {
    const baseUrl = apiUrl || (import.meta.env.DEV ? "http://localhost:8000" : "https://livepet.onrender.com");
    // /version responde sem consultar o banco. Sem cabeçalhos extras, para o
    // navegador não precisar pedir permissão antes (preflight).
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/version?t=${Date.now()}`, {
      cache: "no-store",
    });

    if (res.ok) {
      const data = await res.json();
      if (data?.deploy_id) {
        handleBackendDeployId(data.deploy_id);
      }
    }
  } catch (err) {
    // Ignora se o servidor estiver reiniciando no Render
  }
}

/**
 * Inicializa a observação periódica e por eventos de janela
 */
export function initVersionChecker(apiUrl) {
  if (typeof window === "undefined") return;

  // 1. Checa a versão do bundle assim que a página carrega
  const updated = checkFrontendBuild();
  if (updated) return;

  // 2. Checa o backend imediatamente
  checkBackendDeploy(apiUrl);

  // 3. Ao voltar para a aba ou focar na janela, verifica se subiu novo deploy
  window.addEventListener("focus", () => checkBackendDeploy(apiUrl));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      checkBackendDeploy(apiUrl);
    }
  });

  // 4. Verificação periódica a cada 2 minutos
  setInterval(() => {
    checkBackendDeploy(apiUrl);
  }, 2 * 60 * 1000);
}

export default {
  init: initVersionChecker,
  checkFrontend: checkFrontendBuild,
  handleBackendDeployId,
  checkBackendDeploy,
  performHardUpdate,
};
