import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import LegalDocument from "./LegalDocument";
import { DOCUMENTOS, PUBLICACAO, versaoDosTermos } from "@/content/legal";

const original = structuredClone(DOCUMENTOS);
const versaoOriginal = PUBLICACAO.versao;
afterEach(() => {
  Object.assign(DOCUMENTOS, structuredClone(original));
  PUBLICACAO.versao = versaoOriginal;
});

// Versão e textos fictícios, só para o teste.
const EXEMPLO = [
  "# Documento de exemplo",
  "",
  "Abertura de exemplo.",
  "",
  "## 1. Seção de exemplo",
  "",
  "Parágrafo de exemplo. Veja a seção 2.",
  "",
  "## 2. Outra seção",
  "",
  "| Coluna A | Coluna B |",
  "|---|---|",
  "| Linha um | Dado um, em https://exemplo.com/pagina. |",
  "",
  "## Fontes",
  "",
  "- Fonte de exemplo.",
].join("\n");
const publicar = (texto = EXEMPLO) => {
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
  it("sem texto final nem versão, mostra 'Texto em preparação'", () => {
    publicar("⟦PREENCHER: texto final⟧");
    PUBLICACAO.versao = "";
    mostrar(documento);

    expect(screen.getByRole("heading", { level: 1, name: titulo })).toBeInTheDocument();
    expect(screen.getByText("Texto em preparação")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voltar para o início" })).toHaveAttribute("href", "/");
  });

  it("texto por preencher não conta como texto final, mesmo com versão", () => {
    publicar("⟦PREENCHER: texto final⟧");
    mostrar(documento);

    expect(screen.getByText("Texto em preparação")).toBeInTheDocument();
    expect(versaoDosTermos()).toBeNull();
  });

  it("com texto e sem versão, continua em preparação", () => {
    publicar();
    PUBLICACAO.versao = "";
    mostrar(documento);

    expect(screen.getByText("Texto em preparação")).toBeInTheDocument();
    expect(screen.queryByText(/Parágrafo de exemplo/)).not.toBeInTheDocument();
  });

  it.each([
    "# Título\n\nFale com {EMAIL}.",
    "# Título\n\nFale com ⟦PREENCHER: e-mail⟧.",
    "# Título\n\nPrazo de 30 dias [CONFIRMAR].",
    "# Título\n\nMulta de 2% [SEM FONTE].",
    "# Título\n\nTexto [VALIDAR com a dona].",
  ])("texto com dado por preencher ou marca de trabalho não é publicado: %s", (texto) => {
    publicar(texto);
    mostrar(documento);

    expect(screen.getByText("Texto em preparação")).toBeInTheDocument();
    expect(versaoDosTermos()).toBeNull();
  });

  it("com versão e os dois textos, mostra o conteúdo e os links para o outro documento", () => {
    publicar();
    mostrar(documento);

    expect(screen.getByRole("heading", { level: 1, name: "Documento de exemplo" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "1. Seção de exemplo" })).toBeInTheDocument();
    expect(screen.getByText(/Parágrafo de exemplo/)).toBeInTheDocument();
    expect(screen.queryByText("Texto em preparação")).not.toBeInTheDocument();

    const links = screen.getAllByRole("link", { name: outro });
    expect(links).toHaveLength(2);
    links.forEach((link) => expect(link).toHaveAttribute("href", caminho));

    // A troca do topo marca o documento que está aberto.
    const troca = screen.getByRole("navigation", { name: "Documentos do LivePet" });
    expect(within(troca).getByRole("link", { name: titulo })).toHaveAttribute("aria-current", "page");
    expect(within(troca).getByRole("link", { name: outro })).not.toHaveAttribute("aria-current");
  });
});

describe("leitura da página", () => {
  it("o índice lista todas as seções, na ordem, e leva o foco ao título tocado", () => {
    publicar();
    mostrar("termos");

    const indice = screen.getByRole("navigation", { name: "Nesta página" });
    const itens = within(indice).getAllByRole("link");
    expect(itens.map((a) => a.textContent)).toEqual(["1. Seção de exemplo", "2. Outra seção", "Fontes"]);
    expect(itens.map((a) => a.getAttribute("href"))).toEqual(["#secao-1", "#secao-2", "#fontes"]);

    fireEvent.click(itens[1]);
    expect(screen.getByRole("heading", { level: 2, name: "2. Outra seção" })).toHaveFocus();
    expect(window.location.hash).toBe("#secao-2");
  });

  it("no celular o índice abre e fecha ao toque e fecha depois da escolha; o texto nunca some", () => {
    publicar();
    mostrar("termos");

    const botao = screen.getByRole("button", { name: /Nesta página/ });
    expect(botao).toHaveTextContent("3 seções");
    expect(botao).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(botao);
    expect(botao).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(within(screen.getByRole("navigation", { name: "Nesta página" })).getAllByRole("link")[0]);
    expect(botao).toHaveAttribute("aria-expanded", "false");
    // As seções ficam sempre abertas: nenhum aviso depende de toque para aparecer.
    expect(screen.getByText(/Parágrafo de exemplo/)).toBeVisible();
    expect(screen.getByText("Fonte de exemplo.")).toBeVisible();
  });

  it("o índice marca a seção que está sendo lida e fecha antes de rolar", async () => {
    publicar();
    mostrar("termos");
    const indice = screen.getByRole("navigation", { name: "Nesta página" });
    const marcada = () => within(indice).queryByRole("link", { current: "location" });

    // Posições de exemplo: a seção 1 já passou do topo, a 2 está no terço de cima, Fontes ainda está abaixo.
    const topos = { "secao-1": -400, "secao-2": 120, fontes: 900 };
    document.querySelectorAll("[data-secao-legal]").forEach((el) => {
      el.getBoundingClientRect = () => ({ top: topos[el.id] });
    });
    fireEvent.scroll(window);
    await waitFor(() => expect(marcada()).toHaveTextContent("2. Outra seção"));

    // No começo da página nenhuma seção fica marcada.
    Object.assign(topos, { "secao-1": 500, "secao-2": 900, fontes: 1500 });
    fireEvent.scroll(window);
    await waitFor(() => expect(marcada()).toBeNull());

    // Ao escolher no índice aberto, ele já está fechado na hora de rolar (senão a seção pararia fora do lugar).
    const botao = screen.getByRole("button", { name: /Nesta página/ });
    fireEvent.click(botao);
    let abertoAoRolar;
    document.getElementById("secao-2").scrollIntoView = () => {
      abertoAoRolar = botao.getAttribute("aria-expanded");
    };
    fireEvent.click(within(indice).getAllByRole("link")[1]);
    expect(abertoAoRolar).toBe("false");
  });

  it("a seção citada no texto vira atalho para ela", () => {
    publicar();
    mostrar("termos");

    const atalho = screen.getByRole("link", { name: "seção 2" });
    expect(atalho).toHaveAttribute("href", "#secao-2");
    fireEvent.click(atalho);
    expect(screen.getByRole("heading", { level: 2, name: "2. Outra seção" })).toHaveFocus();
  });

  it("endereço de fonte abre em outra aba, com aviso para o leitor de tela", () => {
    publicar();
    mostrar("termos");

    const link = screen.getByRole("link", { name: /https:\/\/exemplo\.com\/pagina/ });
    expect(link).toHaveAttribute("href", "https://exemplo.com/pagina");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link).toHaveAccessibleName("https://exemplo.com/pagina (abre em nova aba)");
  });

  it("a tabela continua sendo tabela para o leitor de tela, com o nome da coluna em cada dado", () => {
    publicar();
    mostrar("termos");

    const tabela = screen.getByRole("table");
    expect(within(tabela).getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "Coluna A",
      "Coluna B",
    ]);
    const celulas = within(tabela).getAllByRole("cell");
    expect(celulas).toHaveLength(2);
    expect(celulas[0]).toHaveTextContent("Linha um");
    // Rótulo visível só no celular; o leitor de tela já ouve o cabeçalho da coluna.
    const rotulo = within(celulas[1]).getByText("Coluna B");
    expect(rotulo).toHaveAttribute("aria-hidden", "true");
  });

  it("só a seção de aviso ganha quadro de destaque", () => {
    publicar();
    DOCUMENTOS.termos.destaques = ["secao-2"];
    mostrar("termos");

    const aviso = screen.getByRole("region", { name: "2. Outra seção" });
    const comum = screen.getByRole("region", { name: "1. Seção de exemplo" });
    expect(aviso.className).toContain("bg-warm-soft");
    expect(comum.className).not.toContain("bg-warm-soft");
  });
});
