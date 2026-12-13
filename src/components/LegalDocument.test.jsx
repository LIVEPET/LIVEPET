import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import LegalDocument from "./LegalDocument";
import EsqueciSenha from "@/pages/EsqueciSenha";

const COMPLETO = {
  NOME: "Empresa de Exemplo Ltda.",
  DOCUMENTO: "00.000.000/0001-00",
  ENDERECO: "Rua de Exemplo, 1, Cidade/UF",
  EMAIL: "contato@exemplo.com",
};

const mostrar = (tela) => render(<MemoryRouter>{tela}</MemoryRouter>);

describe.each(["termos", "privacidade", "cookies"])("página de %s", (documento) => {
  it("sem os dados do responsável, o site publicado mostra só 'em preparação'", () => {
    const { container } = mostrar(<LegalDocument documento={documento} dados={{}} rascunho={false} />);

    expect(screen.getByText(/Página em preparação/)).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/PREENCHER|⟦|\{[A-Z_]+\}/);
    expect(container.querySelectorAll("h2")).toHaveLength(0);
  });

  it("faltando um único dado, continua em preparação", () => {
    mostrar(<LegalDocument documento={documento} dados={{ ...COMPLETO, EMAIL: "" }} rascunho={false} />);

    expect(screen.getByText(/Página em preparação/)).toBeInTheDocument();
  });

  it("no rascunho, mostra o aviso e marca onde entram os dados", () => {
    const { container } = mostrar(<LegalDocument documento={documento} dados={{}} rascunho />);

    expect(screen.getByRole("note")).toHaveTextContent(/RASCUNHO/);
    expect(container.querySelectorAll("mark").length).toBeGreaterThan(0);
    expect(container.textContent).toContain("⟦PREENCHER: e-mail de atendimento⟧");
  });

  it("com os dados completos, mostra o texto sem marcas", () => {
    const { container } = mostrar(<LegalDocument documento={documento} dados={COMPLETO} rascunho={false} />);

    expect(screen.queryByText(/Página em preparação/)).not.toBeInTheDocument();
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
    expect(container.textContent).toContain("contato@exemplo.com");
    expect(container.textContent).not.toMatch(/PREENCHER|⟦|\{[A-Z_]+\}|\*\*/);
    expect(container.querySelectorAll("h1")).toHaveLength(1);
    expect(container.querySelectorAll("h2").length).toBeGreaterThan(3);
  });
});

describe("páginas legais", () => {
  it("ligam umas às outras", () => {
    mostrar(<LegalDocument documento="termos" dados={COMPLETO} rascunho={false} />);

    expect(screen.getByRole("link", { name: "Política de Privacidade" })).toHaveAttribute("href", "/privacidade");
    expect(screen.getByRole("link", { name: "Aviso de Cookies" })).toHaveAttribute("href", "/cookies");
  });
});

describe("Esqueci minha senha", () => {
  it("sem o e-mail de atendimento, o site publicado mostra só 'em preparação'", () => {
    const { container } = mostrar(<EsqueciSenha dados={{}} rascunho={false} />);

    expect(screen.getByText(/Página em preparação/)).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/PREENCHER|⟦/);
  });

  it("com o e-mail, explica como pedir a troca e não tem formulário", () => {
    const { container } = mostrar(<EsqueciSenha dados={COMPLETO} rascunho={false} />);

    expect(screen.getByRole("link", { name: "contato@exemplo.com" })).toHaveAttribute(
      "href",
      expect.stringMatching(/^mailto:contato@exemplo\.com\?subject=/),
    );
    expect(screen.getByText(/confirmar a sua identidade/)).toBeInTheDocument();
    expect(screen.getByText(/Não há envio automático/)).toBeInTheDocument();
    expect(container.querySelectorAll("form, input, button")).toHaveLength(0);
    expect(screen.getByRole("link", { name: "Voltar para o login" })).toHaveAttribute("href", "/login");
  });

  it("no rascunho, marca onde entra o e-mail", () => {
    const { container } = mostrar(<EsqueciSenha dados={{}} rascunho />);

    expect(screen.getByRole("note")).toHaveTextContent(/RASCUNHO/);
    expect(container.textContent).toContain("⟦PREENCHER: e-mail de atendimento⟧");
  });
});
