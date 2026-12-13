import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, it, expect } from "vitest";
import Footer from "./Footer";

const renderFooter = () =>
  render(
    <MemoryRouter>
      <Footer />
    </MemoryRouter>
  );

describe("Footer", () => {
  it("renderiza as colunas de links", () => {
    renderFooter();
    expect(screen.getByText("Produto")).toBeTruthy();
    expect(screen.getByText("Comunidade")).toBeTruthy();
    expect(screen.getByText("Suporte")).toBeTruthy();
  });

  it("aponta os links internos para as rotas corretas", () => {
    renderFooter();
    expect(screen.getByText("Meus Pets").getAttribute("href")).toBe("/pets");
    expect(screen.getByText("Pedigree").getAttribute("href")).toBe("/pedigree");
  });

  it("leva aos Termos, à Política de Privacidade e ao Aviso de Cookies", () => {
    renderFooter();
    expect(screen.getByText("Termos de Uso").getAttribute("href")).toBe("/termos");
    expect(screen.getByText("Política de Privacidade").getAttribute("href")).toBe("/privacidade");
    expect(screen.getByText("Aviso de Cookies").getAttribute("href")).toBe("/cookies");
  });
});
