import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import LegalDocument from "./LegalDocument";
import { DOCUMENTOS, PUBLICACAO, versaoDosTermos } from "@/content/legal";

const original = structuredClone(DOCUMENTOS);
afterEach(() => {
  Object.assign(DOCUMENTOS, structuredClone(original));
  PUBLICACAO.versao = "";
});

// Versão e textos fictícios, só para o teste.
const publicar = (texto = "# Documento de exemplo\n\n## Seção de exemplo\n\nParágrafo de exemplo.") => {
  PUBLICACAO.versao = "versao-de-teste";
  DOCUMENTOS.termos.texto = texto;
  DOCUMENTOS.privacidade.texto = texto;
};
const mostrar = (documento) =>
  render(
    <MemoryRouter>
      <LegalDocument documento={documento} />
    </MemoryRouter>,
  );

describe.each([
  ["termos", "Termos de Uso", "Política de Privacidade", "/privacidade"],
  ["privacidade", "Política de Privacidade", "Termos de Uso", "/termos"],
])("página de %s", (documento, titulo, outro, caminho) => {
  it("no repositório, sem texto final nem versão, mostra 'Texto em preparação'", () => {
    mostrar(documento);

    expect(screen.getByRole("heading", { level: 1, name: titulo })).toBeInTheDocument();
    expect(screen.getByText("Texto em preparação")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voltar para o início" })).toHaveAttribute("href", "/");
  });

  it("o que está no repositório não conta como texto final, mesmo com versão", () => {
    PUBLICACAO.versao = "versao-de-teste";
    mostrar(documento);

    expect(screen.getByText("Texto em preparação")).toBeInTheDocument();
    expect(versaoDosTermos()).toBeNull();
  });

  it("com texto e sem versão, continua em preparação", () => {
    publicar();
    PUBLICACAO.versao = "";
    mostrar(documento);

    expect(screen.getByText("Texto em preparação")).toBeInTheDocument();
    expect(screen.queryByText("Parágrafo de exemplo.")).not.toBeInTheDocument();
  });

  it.each(["# Título\n\nFale com {EMAIL}.", "# Título\n\nFale com ⟦PREENCHER: e-mail⟧."])(
    "texto com dado por preencher não é publicado: %s",
    (texto) => {
      publicar(texto);
      mostrar(documento);

      expect(screen.getByText("Texto em preparação")).toBeInTheDocument();
    },
  );

  it("com versão e os dois textos, mostra o conteúdo e o link para o outro", () => {
    publicar();
    mostrar(documento);

    expect(screen.getByRole("heading", { level: 2, name: "Seção de exemplo" })).toBeInTheDocument();
    expect(screen.getByText("Parágrafo de exemplo.")).toBeInTheDocument();
    expect(screen.queryByText("Texto em preparação")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: outro })).toHaveAttribute("href", caminho);
  });
});
