import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authService } from "./api";

// Tudo aqui é de exemplo: servidor de mentira, token e pessoa fictícios.
const TOKEN = "livepet_access_token";
const USUARIO = "livepet_current_user";
const TUTOR = { id: 7, nome: "Pessoa de Exemplo", email: "exemplo@exemplo.com" };

const responder = (status, corpo) => ({
  ok: status < 400,
  status,
  headers: new Headers(),
  json: async () => corpo,
});

// Servidor de mentira: guarda cada pedido e responde o que o teste mandar.
const servidor = (...respostas) => {
  const pedidos = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url, opcoes = {}) => {
      pedidos.push({
        url: String(url),
        metodo: opcoes.method ?? "GET",
        corpo: opcoes.body ? JSON.parse(opcoes.body) : undefined,
        cabecalhos: opcoes.headers ?? {},
      });
      return respostas[Math.min(pedidos.length, respostas.length) - 1];
    }),
  );
  return pedidos;
};

const entrar = () => {
  localStorage.setItem(TOKEN, "token-de-exemplo");
  localStorage.setItem(USUARIO, JSON.stringify(TUTOR));
};

beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

// Token de exemplo no formato que o servidor usa: o trecho do meio traz a hora da entrada ("iat").
const tokenDeExemplo = (dados) => {
  const meio = btoa(JSON.stringify(dados)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `cabecalho.${meio}.assinatura`;
};
const agora = () => Math.floor(Date.now() / 1000);

describe("authService.loginRecente", () => {
  it("entrada de agora ou de até 10 minutos atrás conta como recente", () => {
    localStorage.setItem(TOKEN, tokenDeExemplo({ sub: "7", iat: agora() }));
    expect(authService.loginRecente()).toBe(true);

    localStorage.setItem(TOKEN, tokenDeExemplo({ sub: "7", iat: agora() - 590 }));
    expect(authService.loginRecente()).toBe(true);
  });

  it("entrada de mais de 10 minutos atrás não conta como recente", () => {
    localStorage.setItem(TOKEN, tokenDeExemplo({ sub: "7", iat: agora() - 601 }));
    expect(authService.loginRecente()).toBe(false);
  });

  it("token sem a hora da entrada, token que não dá para ler ou sem token: não é recente", () => {
    expect(authService.loginRecente()).toBe(false);

    localStorage.setItem(TOKEN, tokenDeExemplo({ sub: "7" }));
    expect(authService.loginRecente()).toBe(false);

    localStorage.setItem(TOKEN, tokenDeExemplo({ sub: "7", iat: "ontem" }));
    expect(authService.loginRecente()).toBe(false);

    localStorage.setItem(TOKEN, "token-de-exemplo");
    expect(authService.loginRecente()).toBe(false);
  });
});

describe("authService.google", () => {
  it("envia só o credential quando não há aceite e guarda a sessão recebida", async () => {
    const pedidos = servidor(responder(200, { access_token: "token-novo", token_type: "bearer", user: TUTOR }));

    await authService.google({ credential: "credential-de-exemplo" });

    expect(pedidos).toHaveLength(1);
    expect(pedidos[0].url).toMatch(/\/api\/v1\/auth\/google$/);
    expect(pedidos[0].metodo).toBe("POST");
    expect(pedidos[0].corpo).toEqual({ credential: "credential-de-exemplo" });
    expect(localStorage.getItem(TOKEN)).toBe("token-novo");
    expect(JSON.parse(localStorage.getItem(USUARIO))).toMatchObject({ id: 7 });
  });

  it("com o aceite, envia o aceite como verdadeiro e a versão dos textos", async () => {
    const pedidos = servidor(responder(200, { access_token: "token-novo", user: TUTOR }));

    await authService.google({ credential: "credential-de-exemplo", aceita_termos: true, versao_termos: "1.1" });

    expect(pedidos[0].corpo).toEqual({
      credential: "credential-de-exemplo",
      aceita_termos: true,
      versao_termos: "1.1",
    });
  });

  it("aceite que não é exatamente verdadeiro não é enviado", async () => {
    const pedidos = servidor(responder(200, { access_token: "token-novo", user: TUTOR }));

    await authService.google({ credential: "credential-de-exemplo", aceita_termos: "sim", versao_termos: "1.1" });

    expect(pedidos[0].corpo).toEqual({ credential: "credential-de-exemplo" });
  });

  it("conta nova sem aceite: o erro sai marcado para a tela pedir o aceite, e nada é guardado", async () => {
    servidor(
      responder(422, {
        detail: "Para criar sua conta, aceite os Termos de Uso e a Política de Privacidade.",
        codigo: "aceite_termos_obrigatorio",
      }),
    );

    const erro = await authService.google({ credential: "credential-de-exemplo" }).catch((e) => e);

    expect(erro.precisaAceite).toBe(true);
    expect(erro.status).toBe(422);
    expect(erro.message).toBe("Para criar sua conta, aceite os Termos de Uso e a Política de Privacidade.");
    expect(localStorage.getItem(TOKEN)).toBeNull();
  });

  it("outro erro 422 não vira pedido de aceite", async () => {
    servidor(responder(422, { detail: [{ msg: "Campo inválido" }] }));

    const erro = await authService.google({ credential: "credential-de-exemplo" }).catch((e) => e);

    expect(erro.precisaAceite).toBeUndefined();
  });

  it("Google recusado não derruba a sessão de quem já estava logado", async () => {
    entrar();
    servidor(responder(401, { detail: "Não foi possível entrar com o Google. Tente de novo." }));

    await expect(authService.google({ credential: "credential-de-exemplo" })).rejects.toThrow(
      "Não foi possível entrar com o Google. Tente de novo.",
    );
    expect(localStorage.getItem(TOKEN)).toBe("token-de-exemplo");
  });

  it("resposta sem token não abre sessão", async () => {
    servidor(responder(200, {}));

    await expect(authService.google({ credential: "credential-de-exemplo" })).rejects.toThrow(
      "Não foi possível entrar com o Google. Tente de novo.",
    );
    expect(localStorage.getItem(TOKEN)).toBeNull();
  });
});

describe("authService.deleteAccount", () => {
  it("pede a exclusão com a palavra EXCLUIR e o token de quem está logado", async () => {
    entrar();
    const pedidos = servidor(responder(204));

    await authService.deleteAccount();

    expect(pedidos).toHaveLength(1);
    expect(pedidos[0].url).toMatch(/\/api\/v1\/auth\/me\/excluir$/);
    expect(pedidos[0].metodo).toBe("POST");
    expect(pedidos[0].corpo).toEqual({ confirmacao: "EXCLUIR" });
    expect(pedidos[0].cabecalhos.Authorization).toBe("Bearer token-de-exemplo");
  });

  it("depois de excluir, apaga do navegador a sessão e as listas dessa pessoa, e só dela", async () => {
    entrar();
    localStorage.setItem("livepet_tarefas__u7", "[1]");
    localStorage.setItem("livepet_favoritos__u7", "[2]");
    localStorage.setItem("livepet_tarefas__u70", "[3]");
    localStorage.setItem("livepet_tarefas__u8", "[4]");
    localStorage.setItem("livepet_tema", "dark");
    servidor(responder(204));

    await authService.deleteAccount();

    expect(localStorage.getItem(TOKEN)).toBeNull();
    expect(localStorage.getItem(USUARIO)).toBeNull();
    expect(localStorage.getItem("livepet_tarefas__u7")).toBeNull();
    expect(localStorage.getItem("livepet_favoritos__u7")).toBeNull();
    // Outra pessoa que usa o mesmo navegador não perde nada, e o tema continua.
    expect(localStorage.getItem("livepet_tarefas__u70")).toBe("[3]");
    expect(localStorage.getItem("livepet_tarefas__u8")).toBe("[4]");
    expect(localStorage.getItem("livepet_tema")).toBe("dark");
    expect(authService.isAuthenticated()).toBe(false);
  });

  it("se o servidor não excluir, nada é apagado do navegador", async () => {
    entrar();
    localStorage.setItem("livepet_tarefas__u7", "[1]");
    servidor(responder(500, { detail: "Não foi possível excluir a conta agora. Nada foi apagado. Tente de novo." }));

    await expect(authService.deleteAccount()).rejects.toThrow(
      "Não foi possível excluir a conta agora. Nada foi apagado. Tente de novo.",
    );
    expect(localStorage.getItem(TOKEN)).toBe("token-de-exemplo");
    expect(localStorage.getItem("livepet_tarefas__u7")).toBe("[1]");
  });

  it("sem internet, nada é apagado do navegador", async () => {
    entrar();
    localStorage.setItem("livepet_tarefas__u7", "[1]");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    await expect(authService.deleteAccount()).rejects.toThrow();
    expect(localStorage.getItem(TOKEN)).toBe("token-de-exemplo");
    expect(localStorage.getItem("livepet_tarefas__u7")).toBe("[1]");
  });
});
