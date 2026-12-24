import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeAll, describe, expect, it, vi } from "vitest";
import Layout from "@/components/Layout";

// Só neste teste a chave do Atlas fica ligada, para conferir onde o botão entra no layout.
vi.mock("@/lib/navigation", async (importOriginal) => ({ ...(await importOriginal()), ATLAS_ATIVO: true }));

const montar = (rota) =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="*" element={<h1>Tela de teste</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

describe("Atlas ligado no layout do tutor", () => {
  beforeAll(() => {
    window.scrollTo = vi.fn();
  });

  it("o botão aparece nas telas do tutor, fora do conteúdo e do menu de baixo", async () => {
    montar("/pets");
    const botao = await screen.findByRole("button", { name: "Abrir ajuda do Atlas" });
    expect(botao.closest("main")).toBeNull();
    expect(botao.closest("nav")).toBeNull();
    expect(botao.closest("header")).toBeNull();
    const menu = document.querySelector(".bottom-nav");
    expect(menu).toBeInTheDocument();
    expect(menu.contains(botao)).toBe(false);
  });

  it("continua fora da página pública do QR Code", async () => {
    montar("/cartao?token=abc");
    expect(await screen.findByRole("heading", { name: "Tela de teste" })).toBeInTheDocument();
    await new Promise((fim) => setTimeout(fim, 300));
    expect(screen.queryByRole("button", { name: /Atlas/ })).toBeNull();
    expect(document.querySelector(".atl-raiz")).toBeNull();
  });
});
