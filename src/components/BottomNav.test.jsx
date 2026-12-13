import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import BottomNav from "./BottomNav";
import { authService } from "@/services/api";

const show = (path = "/") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <BottomNav />
    </MemoryRouter>,
  );

const signIn = () => {
  vi.spyOn(authService, "getCurrentUser").mockReturnValue({ email: "teste@exemplo.com" });
  vi.spyOn(authService, "onAuthStateChange").mockReturnValue(() => {});
};

describe("BottomNav", () => {
  afterEach(() => vi.restoreAllMocks());

  it("mostra Início, Vitrine Pet, Parcerias e Entrar para visitante", () => {
    show("/parcerias");
    const nav = screen.getByRole("navigation", { name: "Navegação principal" });
    expect(within(nav).getAllByRole("link").map((a) => a.textContent)).toEqual([
      "Início",
      "Vitrine Pet",
      "Parcerias",
      "Entrar",
    ]);
    expect(screen.getByRole("link", { name: "Parcerias" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("button", { name: "Mais" })).toBeNull();
  });

  it("mostra os atalhos de quem está logado e abre o Mais", () => {
    signIn();
    show("/saude");
    expect(screen.getByRole("link", { name: "Saúde" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByRole("button", { name: "Mais" }));
    const dialog = screen.getByRole("dialog", { name: "Mais opções" });
    expect(within(dialog).getByRole("link", { name: "Vitrine Pet" })).toHaveAttribute("href", "/vitrine-pet");
    expect(within(dialog).getByRole("link", { name: "Adicionar pet" })).toHaveAttribute("href", "/pets/novo");
    expect(within(dialog).getByRole("button", { name: "Fechar mais opções" })).toBeInTheDocument();
  });

  it("acende só o Mais quando a página está dentro dele", () => {
    signIn();
    show("/historico-medico");
    expect(screen.getByRole("link", { name: "Saúde" })).not.toHaveAttribute("aria-current");
  });
});
