import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  authService,
  clearStoredAuth,
  clearStoredClinicAuth,
  getAuthToken,
  getClinicAuthToken,
  getStoredClinic,
  getStoredUser,
  setStoredAuth,
  setStoredClinicAuth,
} from "./api";

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("sessão do tutor no navegador", () => {
  it("guarda o token e o usuário depois do login", () => {
    setStoredAuth("token-abc", { id: 1, nome: "Yasmim Viana" });

    expect(getAuthToken()).toBe("token-abc");
    expect(getStoredUser()).toEqual({ id: 1, nome: "Yasmim Viana" });
    expect(localStorage.getItem("livepet_access_token")).toBe("token-abc");
  });

  it("apaga o token e o usuário ao sair", () => {
    setStoredAuth("token-abc", { id: 1 });
    clearStoredAuth();

    expect(getAuthToken()).toBeNull();
    expect(getStoredUser()).toBeNull();
  });

  it("continua de pé quando o navegador bloqueia o armazenamento", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });

    expect(() => setStoredAuth("token-abc", { id: 1 })).not.toThrow();
    expect(getAuthToken()).toBeNull();
    expect(getStoredUser()).toBeNull();
  });
});

describe("sessão da clínica no navegador", () => {
  it("guarda e apaga o token da clínica", () => {
    setStoredClinicAuth("token-clinica", { id: 7, nome: "Clínica Teste" });
    expect(getClinicAuthToken()).toBe("token-clinica");
    expect(getStoredClinic()).toEqual({ id: 7, nome: "Clínica Teste" });

    clearStoredClinicAuth();
    expect(getClinicAuthToken()).toBeNull();
    expect(getStoredClinic()).toBeNull();
  });
});

describe("conferência da senha atual (#176)", () => {
  const resposta = (status, body) =>
    Promise.resolve({ ok: status < 400, status, headers: { get: () => null }, json: async () => body });

  it("senha errada devolve false e mantém o tutor logado", async () => {
    setStoredAuth("token-abc", { id: 1, email: "yasmim@livepet.com" });
    vi.spyOn(globalThis, "fetch").mockImplementation(() => resposta(401, { detail: "E-mail ou senha incorretos." }));

    await expect(authService.verifyPassword({ email: "yasmim@livepet.com", senha: "errada1" })).resolves.toBe(false);
    expect(getAuthToken()).toBe("token-abc");
    expect(getStoredUser()).toEqual({ id: 1, email: "yasmim@livepet.com" });
  });

  it("senha certa devolve true sem trocar o token guardado", async () => {
    setStoredAuth("token-abc", { id: 1 });
    vi.spyOn(globalThis, "fetch").mockImplementation(() =>
      resposta(200, { access_token: "token-novo", user: { id: 1 } }),
    );

    await expect(authService.verifyPassword({ email: "yasmim@livepet.com", senha: "livepet1" })).resolves.toBe(true);
    expect(getAuthToken()).toBe("token-abc");
  });

  it("erro do servidor (não 401) é repassado para a tela avisar", async () => {
    setStoredAuth("token-abc", { id: 1 });
    vi.spyOn(globalThis, "fetch").mockImplementation(() => resposta(503, { detail: "Serviço indisponível" }));

    await expect(authService.verifyPassword({ email: "a@b.com", senha: "livepet1" })).rejects.toThrow("Serviço indisponível");
    expect(getAuthToken()).toBe("token-abc");
  });
});

describe("entrada com Google", () => {
  const resposta = (status, body) =>
    Promise.resolve({ ok: status < 400, status, headers: { get: () => null }, json: async () => body });
  const corpoEnviado = (espia) => JSON.parse(espia.mock.calls[0][1].body);

  it("resposta ok guarda a sessão", async () => {
    const espia = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(() =>
        resposta(200, { status: "ok", access_token: "token-google", token_type: "bearer", user: { id: 5, tem_senha: false } }),
      );

    const dados = await authService.google({ credential: "comprovante-de-teste" });

    expect(dados.status).toBe("ok");
    expect(espia.mock.calls[0][0]).toMatch(/\/api\/v1\/auth\/google$/);
    expect(espia.mock.calls[0][1].method).toBe("POST");
    expect(corpoEnviado(espia)).toEqual({ credential: "comprovante-de-teste" });
    expect(getAuthToken()).toBe("token-google");
    expect(getStoredUser()).toEqual({ id: 5, tem_senha: false });
  });

  it("respostas cadastro e ligar não abrem sessão nem guardam o comprovante", async () => {
    const espia = vi.spyOn(globalThis, "fetch");
    espia.mockImplementationOnce(() => resposta(200, { status: "cadastro", email: "nova@exemplo.com", nome: "Nova" }));
    espia.mockImplementationOnce(() => resposta(200, { status: "ligar", email: "tutor@exemplo.com" }));

    await expect(authService.google({ credential: "comprovante-de-teste" })).resolves.toMatchObject({ status: "cadastro" });
    await expect(authService.google({ credential: "comprovante-de-teste" })).resolves.toMatchObject({ status: "ligar" });

    expect(getAuthToken()).toBeNull();
    expect(getStoredUser()).toBeNull();
    expect(JSON.stringify({ ...localStorage })).not.toContain("comprovante-de-teste");
  });

  it("reenvia o mesmo comprovante com os dados pedidos", async () => {
    const espia = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(() => resposta(200, { status: "ok", access_token: "t", user: { id: 6 } }));

    await authService.google({
      credential: "comprovante-de-teste",
      dataNascimento: "1990-05-10",
      aceiteTermos: true,
      aceitePrivacidade: true,
    });
    expect(corpoEnviado(espia)).toEqual({
      credential: "comprovante-de-teste",
      data_nascimento: "1990-05-10",
      aceite_termos: true,
      aceite_privacidade: true,
    });

    espia.mockClear();
    await authService.google({ credential: "comprovante-de-teste", senha: "livepet1" });
    expect(corpoEnviado(espia)).toEqual({ credential: "comprovante-de-teste", senha: "livepet1" });
  });

  it("recusa (401) não derruba quem já está logado", async () => {
    setStoredAuth("token-abc", { id: 1 });
    vi.spyOn(globalThis, "fetch").mockImplementation(() => resposta(401, { detail: "Senha incorreta." }));

    await expect(authService.google({ credential: "comprovante-de-teste", senha: "errada1" })).rejects.toMatchObject({
      status: 401,
      message: "Senha incorreta.",
    });
    expect(getAuthToken()).toBe("token-abc");
    expect(getStoredUser()).toEqual({ id: 1 });
  });
});
