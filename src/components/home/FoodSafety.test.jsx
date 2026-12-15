import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import FoodSafety, { ALIMENTO_INTERVAL_MS } from "./FoodSafety";
import { alimentosPets, FONTES, LIDO_EM, VEREDITOS } from "@/data/alimentosPets";

const fonte = FONTES.aspcaEvitar;
const itens = [
  { id: "a", nome: "Primeiro", quem: "Cães", veredito: "nao", texto: "Texto A", fontes: [fonte] },
  { id: "b", nome: "Segundo", quem: "Gatos", veredito: "cuidado", texto: "Texto B", fontes: [fonte, FONTES.akcHumanos] },
];
const wait = (ms) => act(() => vi.advanceTimersByTime(ms));

describe("FoodSafety", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("mostra título do bloco, veredito em texto, quem e a fonte com link", () => {
    render(<FoodSafety itens={itens} />);
    expect(screen.getByRole("heading", { name: "Fora do pote do seu pet" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Primeiro" })).toBeInTheDocument();
    expect(screen.getByText(VEREDITOS.nao)).toBeVisible();
    const link = screen.getByRole("link", { name: /ASPCA, People Foods to Avoid/ });
    expect(link).toHaveAttribute("href", fonte.url);
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(screen.queryByRole("heading", { name: "Segundo" })).not.toBeInTheDocument();
  });

  it("troca sozinho a cada 12 segundos e volta ao começo", () => {
    render(<FoodSafety itens={itens} />);
    wait(ALIMENTO_INTERVAL_MS - 1);
    expect(screen.getByRole("heading", { name: "Primeiro" })).toBeInTheDocument();
    wait(1);
    expect(screen.getByRole("heading", { name: "Segundo" })).toBeInTheDocument();
    wait(ALIMENTO_INTERVAL_MS);
    expect(screen.getByRole("heading", { name: "Primeiro" })).toBeInTheDocument();
  });

  it("tem setas e pausa", () => {
    render(<FoodSafety itens={itens} />);
    fireEvent.click(screen.getByRole("button", { name: /próximo alimento/i }));
    expect(screen.getByRole("heading", { name: "Segundo" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /alimento anterior/i }));
    expect(screen.getByRole("heading", { name: "Primeiro" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /pausar a troca automática/i }));
    wait(ALIMENTO_INTERVAL_MS * 3);
    expect(screen.getByRole("heading", { name: "Primeiro" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /continuar a troca automática/i }));
    wait(ALIMENTO_INTERVAL_MS);
    expect(screen.getByRole("heading", { name: "Segundo" })).toBeInTheDocument();
  });

  it("começa parado para quem pede menos movimento", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    render(<FoodSafety itens={itens} />);
    wait(ALIMENTO_INTERVAL_MS * 3);
    expect(screen.getByRole("heading", { name: "Primeiro" })).toBeInTheDocument();
  });

  it("mantém os alimentos que já existiam: chocolate, cebola e alho, uva e xilitol", () => {
    const nomes = alimentosPets.map((item) => item.nome).join(" | ");
    expect(nomes).toMatch(/Chocolate/);
    expect(nomes).toMatch(/Cebola, alho/);
    expect(nomes).toMatch(/Uva e uva-passa/);
    expect(nomes).toMatch(/Xilitol/);
  });
});

describe("alimentosPets (dados)", () => {
  it("tem bem mais que os 4 alimentos de antes, e dos dois tipos", () => {
    expect(alimentosPets.length).toBeGreaterThanOrEqual(20);
    expect(alimentosPets.some((item) => item.veredito === "nao")).toBe(true);
    expect(alimentosPets.some((item) => item.veredito === "cuidado")).toBe(true);
  });

  it("todo cartão tem veredito válido, texto e pelo menos uma fonte com link seguro", () => {
    const ids = new Set();
    for (const item of alimentosPets) {
      expect(ids.has(item.id)).toBe(false);
      ids.add(item.id);
      expect(Object.keys(VEREDITOS)).toContain(item.veredito);
      expect(item.nome && item.texto && item.quem).toBeTruthy();
      expect(["Cães", "Gatos", "Cães e gatos", "Pets em geral"]).toContain(item.quem);
      expect(item.fontes.length).toBeGreaterThanOrEqual(1);
      for (const f of item.fontes) {
        expect(f.nome && f.titulo).toBeTruthy();
        expect(f.url).toMatch(/^https:\/\//);
      }
    }
    expect(LIDO_EM).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
  });

  it("cartão para cães e gatos cita ao menos uma fonte que fala de gatos", () => {
    const fontesDeGatos = new Set([FONTES.cornellGatos.url, FONTES.petmdGatos.url]);
    for (const item of alimentosPets.filter((i) => i.quem === "Cães e gatos" && i.veredito !== "aviso")) {
      const temGatos = item.fontes.some((f) => fontesDeGatos.has(f.url) || f.url === FONTES.aspcaEvitar.url);
      expect(temGatos).toBe(true);
    }
  });
});
