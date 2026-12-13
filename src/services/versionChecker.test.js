import { afterEach, describe, expect, it, vi } from "vitest";

import { buildReloadUrl, checkBackendDeploy, handleBackendDeployId, performHardUpdate } from "./versionChecker";

describe("performHardUpdate", () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("recarrega no mesmo endereço sem tirar a pessoa da conta", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    localStorage.setItem("livepet_access_token", "token-do-tutor");
    localStorage.setItem("livepet_current_user", JSON.stringify({ id: 1 }));
    localStorage.setItem("livepet_clinic_access_token", "token-da-clinica");
    const navigate = vi.fn();

    await performHardUpdate("teste", { navigate });

    expect(localStorage.getItem("livepet_access_token")).toBe("token-do-tutor");
    expect(localStorage.getItem("livepet_current_user")).toBe(JSON.stringify({ id: 1 }));
    expect(localStorage.getItem("livepet_clinic_access_token")).toBe("token-da-clinica");
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0][0]).toMatch(/^\/\?v=\d+&reload=deploy$/);
  });
});

describe("handleBackendDeployId", () => {
  afterEach(() => {
    localStorage.clear();
  });

  it("só guarda o identificador na primeira vez e não faz nada se ele não mudou", () => {
    handleBackendDeployId("deploy-1");
    expect(localStorage.getItem("livepet_backend_deploy_id")).toBe("deploy-1");

    handleBackendDeployId("deploy-1");
    expect(localStorage.getItem("livepet_backend_deploy_id")).toBe("deploy-1");
    expect(localStorage.getItem("livepet_last_forced_reload_at")).toBeNull();
  });
});

describe("checkBackendDeploy", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("consulta /version, que não usa o banco, e sem cabeçalhos extras", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ deploy_id: "deploy-1" }) });
    vi.stubGlobal("fetch", fetchMock);

    await checkBackendDeploy("https://api.exemplo.test/");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toMatch(/^https:\/\/api\.exemplo\.test\/version\?t=\d+$/);
    // Qualquer cabeçalho a mais faz o navegador pedir permissão antes e a chamada falha.
    expect(options).toEqual({ cache: "no-store" });
    expect(localStorage.getItem("livepet_backend_deploy_id")).toBe("deploy-1");
  });

  it("não guarda nada quando a resposta não é de sucesso", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({ deploy_id: "deploy-2" }) }));

    await checkBackendDeploy("https://api.exemplo.test");

    expect(localStorage.getItem("livepet_backend_deploy_id")).toBeNull();
  });

  it("não quebra quando o servidor está fora do ar", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("fora do ar")));

    await expect(checkBackendDeploy("https://api.exemplo.test")).resolves.toBeUndefined();
  });
});

describe("buildReloadUrl", () => {
  it("mantém os parâmetros que já estavam no endereço", () => {
    const url = buildReloadUrl({ pathname: "/cartao", search: "?token=abc123", hash: "" }, 1700);
    expect(url).toBe("/cartao?token=abc123&v=1700&reload=deploy");
  });

  it("não repete os parâmetros de controle numa segunda recarga", () => {
    const url = buildReloadUrl({ pathname: "/cartao", search: "?token=abc123&v=1&reload=deploy", hash: "" }, 2);
    expect(url).toBe("/cartao?token=abc123&v=2&reload=deploy");
  });

  it("recarrega sempre dentro do próprio site", () => {
    expect(buildReloadUrl({ pathname: "//outro.exemplo/x", search: "", hash: "" }, 5)).toBe("/outro.exemplo/x?v=5&reload=deploy");
    expect(buildReloadUrl({ pathname: "/\\outro.exemplo", search: "", hash: "" }, 5)).toBe("/outro.exemplo?v=5&reload=deploy");
    expect(buildReloadUrl({ pathname: "", search: "", hash: "" }, 5)).toBe("/?v=5&reload=deploy");
  });

  it("funciona sem parâmetros e mantém a âncora", () => {
    expect(buildReloadUrl({ pathname: "/login", search: "", hash: "" }, 5)).toBe("/login?v=5&reload=deploy");
    expect(buildReloadUrl({ pathname: "/", search: "", hash: "#topo" }, 5)).toBe("/?v=5&reload=deploy#topo");
  });
});
