// Entrada com Google (Google Identity Services).
// VITE_GOOGLE_CLIENT_ID é o identificador público do app no Google (não é segredo).
// Variável vazia: o botão não aparece e nada do Google é carregado.

const GSI_SRC = "https://accounts.google.com/gsi/client";

// Lido a cada uso, e não uma vez só, para os testes poderem ligar e desligar.
export const googleClientId = () => String(import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "").trim();

let carregamento = null;

// Busca o código oficial do Google só quando a tela pede.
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
      script.onload = () => {
        if (window.google?.accounts?.id) resolve(window.google);
        else falhar();
      };
      script.onerror = falhar;
      document.head.appendChild(script);
    });
  }
  return carregamento;
};

// O Google pede uma só inicialização por página. Quem recebe a resposta pode mudar
// (a tela é montada de novo), então a resposta passa por este ponto único.
let iniciadoEm = null;
let receptor = null;

/** Carrega e inicializa o Google uma vez. Devolve o objeto `google`. */
export const prepararGoogle = async (clientId) => {
  const google = await carregarGoogle();
  if (iniciadoEm !== google.accounts.id) {
    google.accounts.id.initialize({
      client_id: clientId,
      callback: (resposta) => receptor?.(resposta?.credential),
      auto_select: false,
      ux_mode: "popup",
    });
    iniciadoEm = google.accounts.id;
  }
  return google;
};

/** Define quem recebe o "credential". Devolve a função que desfaz. */
export const ouvirGoogle = (funcao) => {
  receptor = funcao;
  return () => {
    if (receptor === funcao) receptor = null;
  };
};

/** Ao sair ou excluir a conta: o Google não deve escolher a conta sozinho na próxima visita. */
export const esquecerGoogle = () => {
  try {
    window.google?.accounts?.id?.disableAutoSelect?.();
  } catch {
    /* o código do Google não foi carregado nesta página */
  }
};
