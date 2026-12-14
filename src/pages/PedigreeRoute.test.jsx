import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import PedigreeRoute from "./PedigreeRoute";
import { authService } from "@/services/api";

vi.mock("./Pedigree", () => ({ default: () => <p>ferramenta de pedigree</p> }));

const show = () =>
  render(
    <MemoryRouter initialEntries={["/pedigree"]}>
      <PedigreeRoute />
    </MemoryRouter>,
  );

describe("PedigreeRoute", () => {
  afterEach(() => vi.restoreAllMocks());

  it("apresenta o pedigree para o visitante, com os três selos e o aviso", () => {
    vi.spyOn(authService, "isAuthenticated").mockReturnValue(false);
    show();
    for (const seal of ["Vínculo aprovado", "Vínculo sob autorização", "Registro declaratório"]) {
      expect(screen.getByRole("heading", { name: seal })).toBeInTheDocument();
    }
    expect(screen.getByText(/não substituem o pedigree oficial/)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Criar conta grátis" })[0]).toHaveAttribute(
      "href",
      "/login?tab=signup",
    );
    expect(screen.queryByText("ferramenta de pedigree")).toBeNull();
  });

  it("mostra a ferramenta para quem já entrou", () => {
    vi.spyOn(authService, "isAuthenticated").mockReturnValue(true);
    show();
    expect(screen.getByText("ferramenta de pedigree")).toBeInTheDocument();
  });
});
