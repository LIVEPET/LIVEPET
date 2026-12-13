import { describe, expect, it, vi } from "vitest";

vi.mock("./api", () => ({ clearStoredAuth: vi.fn() }));

import { buildReloadUrl } from "./versionChecker";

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
