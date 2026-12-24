import { act, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import Layout from "@/components/Layout";
import { ATLAS_ATIVO, ATLAS_CONTAS } from "@/lib/navigation";
import { clearStoredAuth, setStoredAuth } from "@/services/api";

// Só neste teste a chave geral do Atlas fica desligada, para conferir que ela vale mais que a lista de contas.
vi.mock("@/lib/navigation", async (importOriginal) => ({ ...(await importOriginal()), ATLAS_ATIVO: false }));

describe("Atlas com a chave geral desligada", () => {
  beforeAll(() => {
    window.scrollTo = vi.fn();
  });
  afterEach(() => act(() => clearStoredAuth()));

  it("a chave está desligada neste teste", () => {
    expect(ATLAS_ATIVO).toBe(false);
  });

  it.each(["/", "/pets", "/saude", "/cartao", "/cartao?token=abc"])("nem a conta da lista vê o botão em %s", async (rota) => {
    setStoredAuth("entrada-de-exemplo", { id: ATLAS_CONTAS[0], nome: "Tutora de exemplo", email: "tutora@example.com" });
    render(
      <MemoryRouter initialEntries={[rota]}>
        <Routes>
          <Route element={<Layout />}>
            <Route path="*" element={<h1>Tela de teste</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByRole("heading", { name: "Tela de teste" })).toBeInTheDocument();
    await new Promise((fim) => setTimeout(fim, 300));
    expect(screen.queryByRole("button", { name: /Atlas/ })).toBeNull();
    expect(document.querySelector(".atl-raiz")).toBeNull();
  });
});
