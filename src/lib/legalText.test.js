import { describe, expect, it } from "vitest";
import { blocos, camposUsados, pedacos, pendencias, preencher } from "./legalText";

describe("preencher", () => {
  it("troca os campos pelos dados", () => {
    expect(preencher("Fale com {EMAIL}.", { EMAIL: "contato@exemplo.com" })).toBe(
      "Fale com contato@exemplo.com.",
    );
  });

  it("marca como pendência o campo vazio, ausente ou só com espaços", () => {
    const texto = preencher("{NOME}, {DOCUMENTO}, {ENDERECO}", { NOME: "", DOCUMENTO: "   " }, {
      NOME: "nome ou razão social",
    });

    expect(texto).toBe("⟦PREENCHER: nome ou razão social⟧, ⟦PREENCHER: DOCUMENTO⟧, ⟦PREENCHER: ENDERECO⟧");
    expect(pendencias(texto)).toHaveLength(3);
  });

  it("não deixa pendência quando todos os dados existem", () => {
    const texto = preencher("{NOME} e {EMAIL}", { NOME: "Exemplo", EMAIL: "a@b.co" });
    expect(pendencias(texto)).toEqual([]);
  });
});

describe("camposUsados", () => {
  it("lista cada campo uma vez", () => {
    expect(camposUsados("{EMAIL} {NOME} {EMAIL}")).toEqual(["EMAIL", "NOME"]);
  });
});

describe("pedacos", () => {
  it("separa texto, negrito, código e pendência", () => {
    expect(pedacos("a **b** `c` ⟦PREENCHER: d⟧ e").map((p) => p.tipo)).toEqual([
      "texto",
      "forte",
      "texto",
      "codigo",
      "texto",
      "pendente",
      "texto",
    ]);
  });

  it("trata como texto comum o que parece código de página", () => {
    expect(pedacos('<img src=x onerror="alert(1)">')).toEqual([
      { tipo: "texto", texto: '<img src=x onerror="alert(1)">' },
    ]);
  });
});

describe("blocos", () => {
  it("reconhece títulos, parágrafos, listas e tabelas", () => {
    const texto = [
      "# Título",
      "",
      "Primeira linha",
      "segunda linha",
      "",
      "## Seção",
      "- um",
      "- dois",
      "",
      "| A | B |",
      "|---|---|",
      "| 1 | 2 |",
    ].join("\r\n");

    expect(blocos(texto)).toEqual([
      { tipo: "titulo", nivel: 1, texto: "Título" },
      { tipo: "paragrafo", linhas: ["Primeira linha", "segunda linha"] },
      { tipo: "titulo", nivel: 2, texto: "Seção" },
      { tipo: "lista", itens: ["um", "dois"] },
      { tipo: "tabela", cabecalho: ["A", "B"], linhas: [["1", "2"]] },
    ]);
  });
});
