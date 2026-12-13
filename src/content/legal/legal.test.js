import { describe, expect, it } from "vitest";
import { DOCUMENTOS } from "./index";
import { DESCRICOES, RESPONSAVEL, camposFaltando } from "./responsavel";
import { blocos, camposUsados, pendencias, preencher } from "@/lib/legalText";

const COMPLETO = {
  NOME: "Empresa de Exemplo Ltda.",
  DOCUMENTO: "00.000.000/0001-00",
  ENDERECO: "Rua de Exemplo, 1, Cidade/UF",
  EMAIL: "contato@exemplo.com",
};

// Marcas de trabalho que nunca podem chegar ao texto que vai para o site.
const PROIBIDO = [/VALIDAR/i, /SÓ COM/i, /NOTA INTERNA/i, /PREENCHER/i, /\[DONO/i, /MINUTA/i, /não publicar/i];

describe.each(Object.entries(DOCUMENTOS))("texto de %s", (_chave, doc) => {
  it("não traz marcas de trabalho", () => {
    for (const marca of PROIBIDO) expect(doc.texto).not.toMatch(marca);
  });

  it("só usa campos que existem nos dados do responsável", () => {
    for (const campo of camposUsados(doc.texto)) expect(DESCRICOES).toHaveProperty(campo);
  });

  it("fica sem pendência e sem campo solto quando os dados estão completos", () => {
    const texto = preencher(doc.texto, COMPLETO, DESCRICOES);

    expect(pendencias(texto)).toEqual([]);
    expect(texto).not.toMatch(/[{}⟦⟧]/);
  });

  it("começa pelo título e tem conteúdo", () => {
    const partes = blocos(doc.texto);

    expect(partes[0]).toMatchObject({ tipo: "titulo", nivel: 1 });
    expect(partes.length).toBeGreaterThan(8);
  });
});

describe("dados do responsável", () => {
  it("lista o que falta", () => {
    expect(camposFaltando({})).toEqual(["NOME", "DOCUMENTO", "ENDERECO", "EMAIL"]);
    expect(camposFaltando({ ...COMPLETO, EMAIL: "  " })).toEqual(["EMAIL"]);
    expect(camposFaltando(COMPLETO)).toEqual([]);
  });

  it("tem os quatro campos pedidos pelos textos", () => {
    expect(Object.keys(RESPONSAVEL).sort()).toEqual(Object.keys(DESCRICOES).sort());
  });
});
