import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildRequestSheetPdf, downloadRequestSheetPdf } from "./requestSheetPdf";
import { SHEET_TEXT } from "./sheetText";
import { foraDaFolha, pdfsGerados, sobrepostos } from "@/test/pdfGravador";

vi.mock("jspdf", async (importOriginal) => {
  const { gravarPdfs } = await import("@/test/pdfGravador");
  return gravarPdfs(await importOriginal());
});

// Dados de exemplo, criados só para o teste.
const orgao = { name: "Órgão de exemplo", site: ["Site de exemplo", "https://orgao.example/pedido"] };
const ficha = {
  entity: orgao,
  situation: "Situação de exemplo",
  groups: [
    ["Animal", [["Nome", "Thor"], ["Raça", "Golden Retriever"], ["Microchip", ""]]],
    ["Pai", [["Nome", "Zeus"], ["Registro", "EX-0001"]]],
  ],
  price: { rows: [["Faixa de exemplo", "R$ 0,00"]] },
};
const textoDe = (doc) => doc.textos.map((t) => t.texto).join(" ");
const margens = { esquerda: 14, direita: 196, topo: 10, base: 290 };

describe("PDF da ficha do pedido de pedigree", () => {
  beforeEach(() => {
    pdfsGerados.length = 0;
  });

  it("leva o aviso de que não é pedigree oficial e o conteúdo da ficha impressa", () => {
    const doc = buildRequestSheetPdf(ficha);
    const texto = textoDe(doc);

    expect(texto).toContain(SHEET_TEXT.warning);
    expect(texto).toContain("não é um pedigree nem um certificado");
    for (const trecho of [
      SHEET_TEXT.brand.toUpperCase(),
      "Situação de exemplo",
      SHEET_TEXT.entity,
      "Órgão de exemplo",
      "Animal",
      "Nome",
      "Thor",
      "Golden Retriever",
      "Microchip",
      "Pai",
      "Zeus",
      "EX-0001",
      SHEET_TEXT.price,
      "Faixa de exemplo",
      "R$ 0,00",
      SHEET_TEXT.signer,
      SHEET_TEXT.signature,
      `${SHEET_TEXT.foot} https://orgao.example/pedido`,
    ]) {
      expect(texto).toContain(trecho);
    }
    expect(doc.getNumberOfPages()).toBe(1);
    expect(foraDaFolha(doc, margens)).toEqual([]);
    expect(sobrepostos(doc)).toEqual([]);
  });

  it("sem valor na tabela, não escreve a parte de preço", () => {
    const doc = buildRequestSheetPdf({ ...ficha, price: { rows: [] } });
    expect(textoDe(doc)).not.toContain("Valor na tabela");
  });

  it("textos compridos quebram a linha e a ficha continua em outra página", () => {
    const comprido = Array.from({ length: 12 }, (_, i) => `valor de exemplo bem comprido ${i + 1}`).join(" ");
    const doc = buildRequestSheetPdf({
      ...ficha,
      situation: "Situação de exemplo com um título comprido o bastante para ocupar mais de uma linha da folha",
      groups: Array.from({ length: 6 }, (_, g) => [
        `Grupo de exemplo ${g + 1}`,
        Array.from({ length: 6 }, (_, i) => [`Campo de exemplo ${i + 1}`, comprido]),
      ]),
    });

    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    expect(foraDaFolha(doc, margens)).toEqual([]);
    expect(sobrepostos(doc)).toEqual([]);
    expect(textoDe(doc)).toContain("Grupo de exemplo 6");
    // As linhas para assinar e o rodapé ficam juntos, na última página.
    const pagina = (trecho) => doc.textos.find((t) => t.texto.includes(trecho)).pagina;
    expect(pagina(SHEET_TEXT.signer)).toBe(doc.getNumberOfPages());
    expect(pagina(SHEET_TEXT.signature)).toBe(doc.getNumberOfPages());
  });

  it("salva com o nome do pet no arquivo", () => {
    const doc = downloadRequestSheetPdf(ficha, "Thor da Silva Ção");
    expect(doc.arquivo).toBe("ficha-pedigree-thor-da-silva-cao.pdf");

    // Nome muito comprido não vira um nome de arquivo sem fim.
    const longo = downloadRequestSheetPdf(ficha, "Nome de exemplo ".repeat(12));
    expect(longo.arquivo).toMatch(/^ficha-pedigree-[a-z0-9-]{1,60}\.pdf$/);
    expect(longo.arquivo).not.toMatch(/-\.pdf$/);
  });
});
