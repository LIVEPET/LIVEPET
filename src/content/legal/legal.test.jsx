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
  it("a versão da tela é a 1.1, a mesma dos dois textos", () => {
    expect(PUBLICACAO.versao).toBe("1.1");
    expect(versaoDosTermos()).toBe("1.1");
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
        "Versão 1.1, de 22 de dezembro de 2026. Vale a partir da publicação.",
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
      "- para pedir vínculo, precisam do código do pet (o do link ou do QR code). Antes da sua resposta, veem só o nome e a espécie do pet;",
    );
    expect(DOCUMENTOS.termos.texto).toContain(
      "- **Clínicas aprovadas** só consultam o cadastro completo e o histórico de saúde do pet cujo vínculo você aprovar. Para pedir o vínculo, precisam do código do pet (o do link ou do QR code) e, antes da sua resposta, veem só o nome e a espécie do pet. Você pode desfazer o vínculo em Meus Pets, e a clínica deixa de ver o cadastro e o histórico do pet.",
    );
  });

  it("os dois textos dizem que a conta pode ser excluída no Perfil e o que fica com a clínica", () => {
    const { termos, privacidade } = DOCUMENTOS;
    expect(termos.texto).toContain("Você também pode excluir a conta no Perfil, em **Excluir conta**.");
    expect(termos.texto).toContain("Os atendimentos que uma clínica registrou ficam com a clínica");
    expect(privacidade.texto).toContain("| Excluir a conta e os dados dela | Perfil, em Excluir conta |");
    expect(privacidade.texto).toContain("**Ao excluir a conta:** saem a conta, os pets,");
    expect(privacidade.texto).toContain("Ficam os atendimentos que uma clínica registrou");
    // O que valia antes do botão existir não pode continuar no texto.
    for (const { texto } of [termos, privacidade]) {
      expect(texto).not.toContain("Ainda não há botão para excluir a conta");
    }
    expect(privacidade.texto).not.toMatch(/ainda não dá para fazer no site:\*\* excluir a conta/);
  });

  it("os dois textos falam da entrada com o Google e que excluir a conta não exclui a conta Google", () => {
    const { termos, privacidade } = DOCUMENTOS;
    expect(termos.texto).toContain("- Você pode criar a conta ou entrar com o Google.");
    expect(termos.texto).toContain("Quem entra só com o Google não usa senha do LivePet.");
    expect(termos.texto).toContain("Excluir a conta do LivePet não exclui a sua conta Google.");
    expect(privacidade.texto).toContain("| Google (Entrar com o Google) |");
    expect(privacidade.texto).toContain("Quem entra só com o Google não tem senha no LivePet");
    expect(privacidade.texto).toContain("Excluir a conta no LivePet não exclui a sua conta Google;");
  });

  it("a política diz o que o LivePet guarda da conta Google e onde tirar o acesso", () => {
    const { privacidade } = DOCUMENTOS;
    expect(privacidade.texto).toContain("O LivePet guarda o nome, o e-mail e o código, e não guarda a foto.");
    expect(privacidade.texto).toContain("use a página de gerenciamento de conexões da sua conta Google.");
    expect(privacidade.texto).not.toContain("página de segurança da sua conta Google");
  });

  it("os textos dizem as duas regras da conta: não junta conta com senha ao Google e exclui só com entrada recente", () => {
    const { termos, privacidade } = DOCUMENTOS;
    const prazo =
      "Por segurança, a exclusão só vale para quem entrou há até 10 minutos; se passou, a tela pede para entrar de novo.";
    expect(termos.texto).toContain(
      "- Se o seu e-mail já tem conta com senha, o LivePet não junta essa conta com o Google. Entre com e-mail e senha.",
    );
    expect(termos.texto).toContain(prazo);
    expect(privacidade.texto).toContain(prazo);
  });

  it("os dois textos dizem o mesmo prazo para as cópias de segurança: até 30 dias", () => {
    const { termos, privacidade } = DOCUMENTOS;
    expect(privacidade.texto).toContain(
      "| Cópias de segurança | Quando você exclui a conta, os dados saem do sistema que está em uso. Cópias de segurança podem guardar esses dados por até **30 dias**.",
    );
    expect(privacidade.texto).toContain('saem do sistema; veja a linha "Cópias de segurança" |');
    expect(privacidade.texto).toContain("e as cópias de segurança por até 30 dias.");
    expect(termos.texto).toContain("e cópias de segurança guardam dados por até 30 dias.");
    // Um prazo só: nenhuma frase de cópias com outro número de dias.
    for (const { texto } of [termos, privacidade]) {
      const prazos = [...texto.matchAll(/cópias? de segurança[^.|]*?por até \**(\d+) dias/gi)].map((m) => m[1]);
      expect(prazos.length).toBeGreaterThan(0);
      expect(new Set(prazos)).toEqual(new Set(["30"]));
    }
  });
});
