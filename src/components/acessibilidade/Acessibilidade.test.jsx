import { afterEach, describe, expect, it } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Aparencia, { CHAVE_TEMA } from "./Aparencia";
import Acessibilidade from "./Acessibilidade";
import BotoesDoTopo from "./BotoesDoTopo";

const montar = (rota = "/pets") =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      <Aparencia>
        <Acessibilidade />
        <BotoesDoTopo />
      </Aparencia>
    </MemoryRouter>,
  );

describe("acessibilidade", () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    document.documentElement.classList.remove("dark");
  });

  it("começa no claro e guarda a escolha do tema escuro", () => {
    montar();
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Usar tema escuro" }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem(CHAVE_TEMA)).toBe("dark");
  });

  it("mantém a área da clínica clara", () => {
    localStorage.setItem(CHAVE_TEMA, "dark");
    montar("/clinica/entrar");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("abre o painel pelo botão, com o aviso sobre o microfone", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Acessibilidade e voz" }));
    expect(screen.getByRole("dialog", { name: "Acessibilidade" })).toBeTruthy();
    expect(screen.getByText(/O microfone só liga quando você pede/)).toBeTruthy();
  });

  it("dá um título a cada tela e oferece pular para o conteúdo", () => {
    montar();
    expect(document.title).toBe("Meus pets | Live Pet");
    expect(screen.getByRole("link", { name: "Pular para o conteúdo" })).toBeTruthy();
  });
});
