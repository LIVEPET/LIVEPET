import { describe, expect, it } from "vitest";
import {
  ancora, blocos, camposUsados, marcasInternas, pedacos, pendencias, preencher, secoes,
} from "./legalText";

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

  it("separa o endereço de internet e deixa fora dele a pontuação da frase", () => {
    expect(pedacos("Veja https://exemplo.com/a#b. Fim (https://exemplo.com/c).")).toEqual([
      { tipo: "texto", texto: "Veja " },
      { tipo: "endereco", texto: "https://exemplo.com/a#b" },
      { tipo: "texto", texto: ". Fim (" },
      { tipo: "endereco", texto: "https://exemplo.com/c" },
      { tipo: "texto", texto: ")." },
    ]);
  });

  it("reconhece a seção citada, inclusive dentro do negrito", () => {
    expect(pedacos("Leia a seção 9 e **a Seção 12**.")).toEqual([
      { tipo: "texto", texto: "Leia a " },
      { tipo: "secao", texto: "seção 9", numero: "9" },
      { tipo: "texto", texto: " e " },
      {
        tipo: "forte",
        partes: [
          { tipo: "texto", texto: "a " },
          { tipo: "secao", texto: "Seção 12", numero: "12" },
        ],
      },
      { tipo: "texto", texto: "." },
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

describe("marcasInternas", () => {
  it("acha as marcas de trabalho e ignora colchetes comuns", () => {
    const texto = "Um [CONFIRMAR] dois [validar com a dona] três [SEM FONTE] quatro [1] e [link].";
    expect(marcasInternas(texto)).toEqual(["[CONFIRMAR]", "[validar com a dona]", "[SEM FONTE]"]);
    expect(marcasInternas("Texto [1] comum.")).toEqual([]);
  });
});

describe("ancora", () => {
  it("usa o número da seção ou, sem número, o título sem acento", () => {
    expect(ancora("3. Que dados tratamos")).toBe("secao-3");
    expect(ancora("12. O que fica no seu navegador")).toBe("secao-12");
    expect(ancora("Fontes")).toBe("fontes");
    expect(ancora("Dúvidas e ajuda")).toBe("duvidas-e-ajuda");
  });
});

describe("secoes", () => {
  it("separa a abertura e junta cada seção com o que vem depois dela", () => {
    const texto = ["# Título", "", "Abertura.", "", "## 1. Primeira", "", "Um.", "", "- a", "", "## Fontes", "", "Dois."].join("\n");
    const { abertura, secoes: lista } = secoes(texto);

    expect(abertura.map((b) => b.tipo)).toEqual(["titulo", "paragrafo"]);
    expect(lista.map(({ id, titulo, numero, nome }) => ({ id, titulo, numero, nome }))).toEqual([
      { id: "secao-1", titulo: "1. Primeira", numero: "1", nome: "Primeira" },
      { id: "fontes", titulo: "Fontes", numero: "", nome: "Fontes" },
    ]);
    expect(lista[0].blocos.map((b) => b.tipo)).toEqual(["paragrafo", "lista"]);
    expect(lista[1].blocos.map((b) => b.tipo)).toEqual(["paragrafo"]);
  });
});
