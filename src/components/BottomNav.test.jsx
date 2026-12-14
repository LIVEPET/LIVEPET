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

  it("mostra Início, Pedigree, Parcerias e Entrar para visitante", () => {
    show("/parcerias");
    const nav = screen.getByRole("navigation", { name: "Navegação principal" });
    expect(within(nav).getAllByRole("link").map((a) => a.textContent)).toEqual([
      "Início",
      "Pedigree",
      "Parcerias",
      "Entrar",
    ]);
    expect(screen.getByRole("link", { name: "Parcerias" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("button", { name: "Mais" })).toBeNull();
  });

  it("mostra os atalhos de quem está logado e abre o Mais", () => {
    signIn();
    show("/saude");
    // A Saúde agora é aberta por dentro de Pets.
    expect(screen.queryByRole("link", { name: "Saúde" })).toBeNull();
    expect(screen.getByRole("link", { name: "Pets" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByRole("button", { name: "Mais" }));
    const dialog = screen.getByRole("dialog", { name: "Mais opções" });
    expect(within(dialog).getByRole("link", { name: "Parcerias" })).toHaveAttribute("href", "/parcerias");
    // Vitrine congelada; Tarefas já é aberta por dentro de Pets.
    expect(within(dialog).queryByRole("link", { name: "Vitrine Pet" })).toBeNull();
    expect(within(dialog).queryByRole("link", { name: "Tarefas" })).toBeNull();
    expect(within(dialog).getByRole("link", { name: "Adicionar pet" })).toHaveAttribute("href", "/pets/novo");
    expect(within(dialog).getByRole("button", { name: "Fechar mais opções" })).toBeInTheDocument();
  });

  it("acende só o Mais quando a página está dentro dele", () => {
    signIn();
    show("/perfil");
    expect(screen.getByRole("link", { name: "Pets" })).not.toHaveAttribute("aria-current");
  });

  it("acende Pets na tela de Tarefas", () => {
    signIn();
    show("/tasks");
    expect(screen.getByRole("link", { name: "Pets" })).toHaveAttribute("aria-current", "page");
  });
});
