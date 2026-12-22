import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AVISO_DE_DADOS,
  CADASTRO,
  CAMPOS,
  COMO_USAMOS,
  conferenciaLigada,
  CONSULTA_DE_CNPJ_LIGADA,
  CONTATO_DE_PRIVACIDADE,
  PERFIL_MOSTRA_RESPONSAVEL,
  RESPONSAVEL_PELOS_DADOS,
} from "@/content/clinicaEntrada";
import ComoUsamosSeusDados from "@/components/clinica-entrada/ComoUsamosSeusDados";

// Valores só de teste: não são os dados reais de quem responde pelo LivePet.
const COM_DADOS = { responsavel: "Pessoa de Exemplo", contato: "privacidade@livepet.exemplo" };
const PERFIL = "No perfil público aparecem nome, cidade, telefone e o responsável técnico com CRMV.";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("Conferência do cadastro: valor de nascença", () => {
  it("nasce ligada sem nenhuma variável e só \"nao\" desliga", () => {
    vi.stubEnv("VITE_CLINICA_CONFERENCIA", "");
    expect(conferenciaLigada()).toBe(true);
    expect(CADASTRO.enviar()).toBe("Enviar para conferência");
    vi.stubEnv("VITE_CLINICA_CONFERENCIA", "sim");
    expect(conferenciaLigada()).toBe(true);
    vi.stubEnv("VITE_CLINICA_CONFERENCIA", "nao");
    expect(conferenciaLigada()).toBe(false);
    expect(CADASTRO.enviar()).toBe("Criar cadastro");
  });
});

describe("Aviso de dados acima do botão de enviar", () => {
  it("consulta ligada, com responsável e contato informados", () => {
    expect(AVISO_DE_DADOS.texto({ conferencia: true, consulta: true, ...COM_DADOS })).toBe(
      "Usamos estes dados para conferir o cadastro, criar o acesso e mostrar a clínica aos tutores. "
      + "Se você informar um CNPJ, enviamos só esse número a um serviço externo de dados públicos (OpenCNPJ ou, se ele não responder, BrasilAPI, que consulta o Minha Receita). "
      + "Esses serviços não são da Receita Federal e podem processar a consulta fora do Brasil. Quem aprova o cadastro é uma pessoa. "
      + PERFIL,
    );
  });

  it("consulta desligada, conferência ligada", () => {
    expect(AVISO_DE_DADOS.texto({ conferencia: true, consulta: false, ...COM_DADOS })).toBe(
      `Usamos estes dados para conferir o cadastro, criar o acesso e mostrar a clínica aos tutores. ${PERFIL}`,
    );
  });

  it("conferência desligada: não fala de conferir nem de consulta", () => {
    const texto = AVISO_DE_DADOS.texto({ conferencia: false, consulta: true, ...COM_DADOS });
    expect(texto).toBe(`Usamos estes dados para criar o acesso e mostrar a clínica aos tutores. ${PERFIL}`);
  });

  it("sem responsável ou contato, usa a frase da consulta desligada mesmo com a consulta ligada", () => {
    const desligada = AVISO_DE_DADOS.texto({ conferencia: true, consulta: false });
    for (const falta of [{}, { responsavel: "Pessoa de Exemplo" }, { contato: "privacidade@livepet.exemplo" },
      { responsavel: "[CONFIRMAR COM O DONO]", contato: "privacidade@livepet.exemplo" },
      { responsavel: "Pessoa de Exemplo", contato: "PREENCHER" }]) {
      expect(AVISO_DE_DADOS.texto({ conferencia: true, consulta: true, responsavel: "", contato: "", ...falta })).toBe(desligada);
    }
  });

  it("sem o responsável no perfil público, a frase do perfil sai", () => {
    expect(AVISO_DE_DADOS.texto({ conferencia: true, consulta: false, perfil: false }))
      .toBe("Usamos estes dados para conferir o cadastro, criar o acesso e mostrar a clínica aos tutores.");
  });

  it("a frase do perfil no campo do CRMV segue a mesma chave do nome", () => {
    const base = "É o registro da pessoa, não o da clínica.";
    expect(CAMPOS.crmv.ajuda(true)).toBe(`${base} Aparece no perfil público.`);
    expect(CAMPOS.crmv.ajuda(false)).toBe(base);
    expect(CAMPOS.crmv.ajuda()).toBe(CAMPOS.crmv.ajuda(PERFIL_MOSTRA_RESPONSAVEL));
    expect(CAMPOS.responsavel.ajuda().includes("perfil público")).toBe(PERFIL_MOSTRA_RESPONSAVEL);
    expect(CAMPOS.crmv.ajuda().includes("perfil público")).toBe(PERFIL_MOSTRA_RESPONSAVEL);
  });

  it("a consulta só pode estar ligada no código com responsável e contato preenchidos", () => {
    const completo = COMO_USAMOS.linhas({ conferencia: true }).length > 0;
    expect(!CONSULTA_DE_CNPJ_LIGADA || completo).toBe(true);
    expect(`${RESPONSAVEL_PELOS_DADOS}${CONTATO_DE_PRIVACIDADE}`).not.toMatch(/confirmar|preencher|\[/i);
  });
});

describe("Bloco \"Como usamos seus dados\"", () => {
  it("não existe sem responsável e contato, nem com texto de preencher", () => {
    expect(COMO_USAMOS.linhas({ responsavel: "", contato: "" })).toEqual([]);
    expect(COMO_USAMOS.linhas({ responsavel: "Pessoa de Exemplo", contato: "" })).toEqual([]);
    expect(COMO_USAMOS.linhas({ responsavel: "[CONFIRMAR COM O DONO]", contato: "[CONFIRMAR COM O DONO]" })).toEqual([]);
    const { container } = render(<ComoUsamosSeusDados linhas={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("com a consulta ligada traz a linha da consulta externa; desligada, não", () => {
    const rotulos = (opcoes) => COMO_USAMOS.linhas({ conferencia: true, ...COM_DADOS, ...opcoes }).map((linha) => linha.rotulo);
    expect(rotulos({ consulta: true })).toEqual(["Quem responde pelos dados", "Contato", "Para quê", "Consulta externa",
      "Compartilhamento", "Por quanto tempo", "Seus direitos (LGPD, art. 18)"]);
    expect(rotulos({ consulta: false })).not.toContain("Consulta externa");
    expect(rotulos({ consulta: true, conferencia: false })).not.toContain("Consulta externa");
  });

  it("abre e fecha na própria tela, por toque ou teclado, sem link", () => {
    render(<ComoUsamosSeusDados linhas={COMO_USAMOS.linhas({ conferencia: true, consulta: true, ...COM_DADOS })} />);
    const botao = screen.getByRole("button", { name: "Como usamos seus dados" });
    expect(botao).toHaveAttribute("type", "button");
    expect(botao).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Pessoa de Exemplo")).not.toBeInTheDocument();

    fireEvent.click(botao);
    expect(botao).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById(botao.getAttribute("aria-controls"))).toBeInTheDocument();
    expect(screen.getByText("Pessoa de Exemplo")).toBeInTheDocument();
    expect(screen.getByText("privacidade@livepet.exemplo")).toBeInTheDocument();
    expect(screen.getByText(/só o CNPJ vai para o OpenCNPJ ou a BrasilAPI/)).toBeInTheDocument();
    expect(screen.getByText(/reclamar à ANPD/)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Política de Privacidade|em breve|CONFIRMAR COM|PREENCHER/i);

    fireEvent.click(botao);
    expect(botao).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Pessoa de Exemplo")).not.toBeInTheDocument();
  });
});
