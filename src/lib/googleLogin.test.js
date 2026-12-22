import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ID de exemplo, só para o teste. Não é um ID real do Google.
const ID_EXEMPLO = "id-de-exemplo.apps.googleusercontent.com";

// Google de mentira: guarda o que a tela pediu, sem falar com o Google de verdade.
const googleFalso = () => ({
  accounts: {
    id: { initialize: vi.fn(), renderButton: vi.fn(), disableAutoSelect: vi.fn() },
  },
});

const scripts = () => [...document.head.querySelectorAll('script[src="https://accounts.google.com/gsi/client"]')];

// O módulo guarda o carregamento; cada teste começa com ele novo.
const carregarModulo = async () => {
  vi.resetModules();
  return import("./googleLogin");
};

beforeEach(() => {
  delete window.google;
  scripts().forEach((s) => s.remove());
});
afterEach(() => {
  vi.unstubAllEnvs();
  delete window.google;
  scripts().forEach((s) => s.remove());
});

describe("googleClientId", () => {
  it("sem a variável, devolve vazio", async () => {
    vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "");
    const { googleClientId } = await carregarModulo();
    expect(googleClientId()).toBe("");
  });

  it("devolve o ID sem espaços nas pontas", async () => {
    vi.stubEnv("VITE_GOOGLE_CLIENT_ID", `  ${ID_EXEMPLO} `);
    const { googleClientId } = await carregarModulo();
    expect(googleClientId()).toBe(ID_EXEMPLO);
  });
});

describe("carregarGoogle", () => {
  it("põe o código oficial do Google na página uma vez só", async () => {
    const { carregarGoogle } = await carregarModulo();
    const primeira = carregarGoogle();
    const segunda = carregarGoogle();

    expect(scripts()).toHaveLength(1);
    window.google = googleFalso();
    scripts()[0].onload();

    await expect(primeira).resolves.toBe(window.google);
    await expect(segunda).resolves.toBe(window.google);
  });

  it("se o código não chega, avisa a falha e deixa tentar de novo", async () => {
    const { carregarGoogle } = await carregarModulo();
    const tentativa = carregarGoogle();
    scripts()[0].onerror();

    await expect(tentativa).rejects.toThrow("Não foi possível carregar a entrada com Google.");
    expect(scripts()).toHaveLength(0);

    const outra = carregarGoogle();
    expect(scripts()).toHaveLength(1);
    window.google = googleFalso();
    scripts()[0].onload();
    await expect(outra).resolves.toBe(window.google);
  });

  it("se o Google já está na página, não carrega de novo", async () => {
    window.google = googleFalso();
    const { carregarGoogle } = await carregarModulo();

    await expect(carregarGoogle()).resolves.toBe(window.google);
    expect(scripts()).toHaveLength(0);
  });
});

describe("prepararGoogle e ouvirGoogle", () => {
  it("inicializa uma vez só, sem escolha automática de conta, e entrega o credential a quem está ouvindo", async () => {
    window.google = googleFalso();
    const { prepararGoogle, ouvirGoogle } = await carregarModulo();
    await prepararGoogle(ID_EXEMPLO);
    await prepararGoogle(ID_EXEMPLO);

    const { initialize } = window.google.accounts.id;
    expect(initialize).toHaveBeenCalledTimes(1);
    expect(initialize.mock.calls[0][0]).toMatchObject({ client_id: ID_EXEMPLO, auto_select: false });

    const responder = initialize.mock.calls[0][0].callback;
    const primeira = vi.fn();
    const parar = ouvirGoogle(primeira);
    responder({ credential: "credential-de-exemplo" });
    expect(primeira).toHaveBeenCalledWith("credential-de-exemplo");

    // Depois de parar de ouvir, a resposta do Google não chega a ninguém.
    parar();
    responder({ credential: "outro" });
    expect(primeira).toHaveBeenCalledTimes(1);
  });

  it("quem parou de ouvir não desliga quem começou depois", async () => {
    window.google = googleFalso();
    const { prepararGoogle, ouvirGoogle } = await carregarModulo();
    await prepararGoogle(ID_EXEMPLO);
    const responder = window.google.accounts.id.initialize.mock.calls[0][0].callback;

    const antiga = vi.fn();
    const nova = vi.fn();
    const pararAntiga = ouvirGoogle(antiga);
    ouvirGoogle(nova);
    pararAntiga();
    responder({ credential: "credential-de-exemplo" });

    expect(antiga).not.toHaveBeenCalled();
    expect(nova).toHaveBeenCalledWith("credential-de-exemplo");
  });
});

describe("esquecerGoogle", () => {
  it("pede ao Google para não escolher a conta sozinho na próxima visita", async () => {
    window.google = googleFalso();
    const { esquecerGoogle } = await carregarModulo();
    esquecerGoogle();
    expect(window.google.accounts.id.disableAutoSelect).toHaveBeenCalledTimes(1);
  });

  it("sem o Google na página, não faz nada e não quebra", async () => {
    const { esquecerGoogle } = await carregarModulo();
    expect(() => esquecerGoogle()).not.toThrow();
  });
});
