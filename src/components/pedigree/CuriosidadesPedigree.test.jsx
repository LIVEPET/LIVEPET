import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CuriosidadesPedigree, { CURIOSIDADE_INTERVAL_MS } from "./CuriosidadesPedigree";
import { curiosidadesPedigree } from "@/data/curiosidadesPedigree";

const itens = [
  {
    id: "a",
    tema: "Tema A",
    titulo: "Primeira",
    texto: "Texto A",
    fonte: { nome: "Fonte A", titulo: "Página A", url: "https://exemplo.org/a", lido: "15/12/2026" },
  },
  {
    id: "b",
    tema: "Tema B",
    titulo: "Segunda",
    texto: "Texto B",
    fonte: { nome: "Fonte B", titulo: "Página B", url: "https://exemplo.org/b", lido: "15/12/2026" },
  },
];
const wait = (ms) => act(() => vi.advanceTimersByTime(ms));

describe("CuriosidadesPedigree", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("mostra uma curiosidade com a fonte e o link logo abaixo", () => {
    render(<CuriosidadesPedigree itens={itens} />);
    expect(screen.getByRole("heading", { name: "Primeira" })).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /Fonte A, Página A/ });
    expect(link).toHaveAttribute("href", "https://exemplo.org/a");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(screen.queryByRole("heading", { name: "Segunda" })).not.toBeInTheDocument();
    expect(screen.getAllByText(/Lido em 15\/12\/2026/)[0]).toBeVisible();
  });

  it("troca sozinha a cada 12 segundos e volta ao começo", () => {
    render(<CuriosidadesPedigree itens={itens} />);
    wait(CURIOSIDADE_INTERVAL_MS - 1);
    expect(screen.getByRole("heading", { name: "Primeira" })).toBeInTheDocument();
    wait(1);
    expect(screen.getByRole("heading", { name: "Segunda" })).toBeInTheDocument();
    wait(CURIOSIDADE_INTERVAL_MS);
    expect(screen.getByRole("heading", { name: "Primeira" })).toBeInTheDocument();
  });

  it("tem setas e pausa para quem quer ler com calma", () => {
    render(<CuriosidadesPedigree itens={itens} />);
    fireEvent.click(screen.getByRole("button", { name: /próxima curiosidade/i }));
    expect(screen.getByRole("heading", { name: "Segunda" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /curiosidade anterior/i }));
    expect(screen.getByRole("heading", { name: "Primeira" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /pausar a troca automática/i }));
    wait(CURIOSIDADE_INTERVAL_MS * 3);
    expect(screen.getByRole("heading", { name: "Primeira" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /continuar a troca automática/i }));
    wait(CURIOSIDADE_INTERVAL_MS);
    expect(screen.getByRole("heading", { name: "Segunda" })).toBeInTheDocument();
  });

  it("começa parado para quem pede menos movimento", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    render(<CuriosidadesPedigree itens={itens} />);
    wait(CURIOSIDADE_INTERVAL_MS * 3);
    expect(screen.getByRole("heading", { name: "Primeira" })).toBeInTheDocument();
  });
});

describe("curiosidadesPedigree (dados)", () => {
  it("toda curiosidade tem fonte com nome, link seguro e data de leitura", () => {
    expect(curiosidadesPedigree.length).toBeGreaterThanOrEqual(5);
    for (const item of curiosidadesPedigree) {
      expect(item.titulo && item.texto && item.tema).toBeTruthy();
      expect(item.fonte.nome).toBeTruthy();
      expect(item.fonte.titulo).toBeTruthy();
      expect(item.fonte.url).toMatch(/^https:\/\//);
      expect(item.fonte.lido).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    }
  });

  it("cobre os três temas pedidos", () => {
    const temas = new Set(curiosidadesPedigree.map((item) => item.tema));
    expect(temas).toEqual(new Set(["Pedigree e registro", "Saúde e genética", "Cuidados e bem-estar"]));
  });
});
