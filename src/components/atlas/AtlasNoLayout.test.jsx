import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeAll, describe, expect, it, vi } from "vitest";
import Layout from "@/components/Layout";
import { ATLAS_ATIVO } from "@/lib/navigation";

// O layout do site como está no código: com a chave do Atlas desligada.
describe("Atlas desligado no layout do tutor", () => {
  beforeAll(() => {
    window.scrollTo = vi.fn();
  });

  it("a chave está desligada", () => {
    expect(ATLAS_ATIVO).toBe(false);
  });

  it.each(["/", "/pets", "/saude", "/cartao", "/cartao?token=abc"])("o site não mostra o botão nem monta a ajuda em %s", async (rota) => {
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
    await new Promise((fim) => setTimeout(fim, 50));
    expect(screen.queryByRole("button", { name: /Atlas/ })).toBeNull();
    expect(document.querySelector(".atl-raiz")).toBeNull();
  });
});
