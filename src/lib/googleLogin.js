// Entrada com Google: fica desligada até existirem as duas variáveis no ambiente do site.
// VITE_GOOGLE_CLIENT_ID é o identificador público do app no Google (não é segredo).

const GSI_SRC = "https://accounts.google.com/gsi/client";

// Lido a cada uso, e não uma vez só, para os testes poderem ligar e desligar.
export const googleLoginConfig = () => {
  const clientId = String(import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "").trim();
  const enabled = import.meta.env.VITE_GOOGLE_LOGIN === "true" && clientId !== "";
  return { enabled, clientId };
};

let carregamento = null;

// Busca o botão oficial do Google só quando a entrada está ligada e a tela pede.
export const carregarGoogle = () => {
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  if (!carregamento) {
    carregamento = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const falhar = () => {
        carregamento = null;
        script.remove();
        reject(new Error("Não foi possível carregar a entrada com Google."));
      };
      script.src = GSI_SRC;
      script.async = true;
      script.onload = () => (window.google?.accounts?.id ? resolve(window.google) : falhar());
      script.onerror = falhar;
      document.head.appendChild(script);
    });
  }
  return carregamento;
};
