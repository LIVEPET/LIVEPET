import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import PetsCategoryHub from "./PetsCategoryHub";

const renderizar = (rota, props = {}) =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      <PetsCategoryHub {...props} />
    </MemoryRouter>,
  );

describe("PetsCategoryHub", () => {
  it("é uma navegação com nome, para o leitor de tela", () => {
    renderizar("/pets");
    expect(
      screen.getByRole("navigation", { name: "Seções de pets" }),
    ).toBeInTheDocument();
  });

  it("marca só a seção atual com aria-current", () => {
    renderizar("/pedigree");
    expect(
      screen.getByRole("link", { name: /Pedigree & Linhagem/ }),
    ).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: /Meus Pets/ })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("mantém os 4 atalhos e o contador de pets", () => {
    renderizar("/pets", { petsCount: 2 });
    expect(screen.getAllByRole("link")).toHaveLength(4);
    expect(screen.getByRole("link", { name: /Meus Pets/ })).toHaveTextContent(
      "2",
    );
  });
});
