import { beforeEach, describe, expect, it, vi } from "vitest";
import { PET_CARD_TEXT, buildPetCardPdf } from "./petCardPdf";
import { pdfsGerados, sobrepostos } from "@/test/pdfGravador";

vi.mock("jspdf", async (importOriginal) => {
  const { gravarPdfs } = await import("@/test/pdfGravador");
  return gravarPdfs(await importOriginal());
});

// Imagem de exemplo com 1 ponto, só para o teste.
const PONTO =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

// Área do cartão: 130 mm de largura a partir de 12 mm, como no cartão impresso.
const dentroDoCartao = (doc) =>
  doc.textos.every((t) => t.esquerda >= 17 - 0.01 && t.direita <= 12 + 130 - 5 - 27.5 - 4 + 0.01 && t.y > 12 && t.y < 120);

describe("PDF do Cartão Animal", () => {
  beforeEach(() => {
    pdfsGerados.length = 0;
  });

  it("leva só o que o cartão impresso leva: nome, resumo, aviso e QR Code", () => {
    const doc = buildPetCardPdf({ name: "Thor", summary: "Cachorro · Golden Retriever · Macho", photo: null, qr: PONTO });

    expect(doc.textos.map((t) => t.texto)).toEqual([
      PET_CARD_TEXT.brand.toUpperCase(),
      "Thor",
      "Cachorro · Golden Retriever · Macho",
      PET_CARD_TEXT.hint,
    ]);
    expect(doc.getNumberOfPages()).toBe(1);
    expect(dentroDoCartao(doc)).toBe(true);
    expect(sobrepostos(doc)).toEqual([]);
  });

  it("nome comprido quebra a linha sem sair do cartão nem passar por cima do QR Code", () => {
    const nome = "Pet de Exemplo com um Nome Muito Mais Comprido do que o Normal";
    const doc = buildPetCardPdf({ name: nome, summary: "Cachorro · Raça de exemplo com nome comprido · Macho", photo: null, qr: PONTO });

    const linhasDoNome = doc.textos.filter((t) => nome.includes(t.texto));
    expect(linhasDoNome.length).toBeGreaterThan(1);
    expect(dentroDoCartao(doc)).toBe(true);
    expect(sobrepostos(doc)).toEqual([]);
  });
});
