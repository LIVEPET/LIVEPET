import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import LegalDocument from "@/components/LegalDocument";
import { blocos, camposUsados, marcasInternas, pendencias, secoes } from "@/lib/legalText";
import { DOCUMENTOS, PUBLICACAO, versaoDosTermos } from "./index";

// Confere os textos que estão no repositório, do jeito que vão para a página.
const mostrar = (documento) =>
  render(
    <MemoryRouter>
      <LegalDocument documento={documento} />
    </MemoryRouter>,
  );

describe("textos publicados", () => {
  it("a versão da tela é a 1.0, a mesma que o servidor confere no aceite", () => {
    expect(PUBLICACAO.versao).toBe("1.0");
    expect(versaoDosTermos()).toBe("1.0");
  });

  describe.each([
    ["termos", "Termos de Uso do LivePet", 15],
    ["privacidade", "Política de Privacidade do LivePet", 14],
  ])("%s", (documento, titulo, quantas) => {
    const { texto, destaques } = DOCUMENTOS[documento];

    it("não tem campo por preencher nem marca de trabalho interno", () => {
      expect(camposUsados(texto)).toEqual([]);
      expect(pendencias(texto)).toEqual([]);
      expect(marcasInternas(texto)).toEqual([]);
      expect(texto).not.toMatch(/\[[^\]]*\]/);
      expect(texto).not.toMatch(/PREENCHER|CONFIRMAR|VALIDAR|SEM FONTE|PENDENTE|REVISAR/);
    });

    it("traz a versão e a data no começo e termina com as fontes", () => {
      const { abertura, secoes: lista } = secoes(texto);

      expect(abertura[0]).toEqual({ tipo: "titulo", nivel: 1, texto: titulo });
      expect(abertura[1].linhas[0]).toBe(
        "Versão 1.0, de 21 de dezembro de 2026. Vale a partir da publicação.",
      );
      expect(lista).toHaveLength(quantas);
      expect(new Set(lista.map((s) => s.id)).size).toBe(quantas);
      expect(lista.at(-1).titulo).toBe("Fontes");
      // Cada linha da tabela de fontes tem nome, publicação e endereço.
      const fontes = lista.at(-1).blocos.find((b) => b.tipo === "tabela");
      expect(fontes.cabecalho).toEqual(["Fonte", "Publicação", "Endereço"]);
      fontes.linhas.forEach((linha) => {
        expect(linha).toHaveLength(3);
        expect(linha[2]).toMatch(/^https:\/\/\S+$/);
      });
    });

    it("toda tabela tem o mesmo número de colunas em todas as linhas", () => {
      const tabelas = blocos(texto).filter((b) => b.tipo === "tabela");
      expect(tabelas.length).toBeGreaterThan(0);
      tabelas.forEach((tabela) =>
        tabela.linhas.forEach((linha) => expect(linha).toHaveLength(tabela.cabecalho.length)),
      );
    });

    it("toda seção citada e toda seção de aviso existem no texto", () => {
      const ids = secoes(texto).secoes.map((s) => s.id);
      const citadas = [...texto.matchAll(/[Ss]eção (\d+)/g)].map((m) => `secao-${m[1]}`);

      [...citadas, ...destaques].forEach((id) => expect(ids).toContain(id));
    });

    it("na página aparece o texto inteiro, sem marca interna e sem sinal de formatação sobrando", () => {
      const { container } = mostrar(documento);

      expect(screen.getByRole("heading", { level: 1, name: titulo })).toBeInTheDocument();
      expect(screen.queryByText("Texto em preparação")).not.toBeInTheDocument();
      expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(quantas + 1);
      expect(
        within(screen.getByRole("navigation", { name: "Nesta página" })).getAllByRole("link"),
      ).toHaveLength(quantas);
      expect(container.querySelector("mark")).toBeNull();
      expect(container.textContent).not.toMatch(/\[[A-ZÀ-Ú ]{3,}[^\]]*\]|⟦|⟧|\{[A-Z_]+\}|\*\*|\|/);
    });
  });

  it("os avisos sobre o que os outros veem ficam em quadro de destaque", () => {
    expect(DOCUMENTOS.termos.destaques).toEqual(["secao-5"]);
    expect(DOCUMENTOS.privacidade.destaques).toEqual(["secao-2"]);
    expect(DOCUMENTOS.termos.texto).toContain("## 5. Atenção: o que outras pessoas veem");
    expect(DOCUMENTOS.privacidade.texto).toContain("## 2. O mais importante");
  });

  it("os dois textos dizem que o responsável e o contato ainda não foram publicados", () => {
    expect(DOCUMENTOS.termos.texto).toContain(
      "O nome de quem responde por ele e um contato de atendimento **ainda não foram publicados**.",
    );
    expect(DOCUMENTOS.privacidade.texto).toContain(
      "O nome de quem responde pelo LivePet e um contato de privacidade **ainda não foram publicados**.",
    );
  });

  it("o que a clínica vê antes da aprovação do vínculo está descrito igual nos dois textos", () => {
    expect(DOCUMENTOS.privacidade.texto).toContain(
      "- para pedir vínculo, precisam do código do pet (o do link ou do QR code). Antes da sua resposta, veem só o nome e a espécie do pet.",
    );
    expect(DOCUMENTOS.termos.texto).toContain(
      "- **Clínicas aprovadas** só consultam o cadastro completo e o histórico de saúde do pet cujo vínculo você aprovar. Para pedir o vínculo, precisam do código do pet (o do link ou do QR code) e, antes da sua resposta, veem só o nome e a espécie do pet. Você pode desfazer o vínculo em Meus Pets, e a clínica deixa de ver o cadastro e o histórico do pet.",
    );
  });
});
