import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Login from "./Login";
import { DOCUMENTOS, PUBLICACAO } from "@/content/legal";

const toastErro = vi.fn();
vi.mock("sonner", () => ({
  toast: {
    error: (...args) => toastErro(...args),
    success: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
  Toaster: () => null,
}));

const original = structuredClone(DOCUMENTOS);
const versaoOriginal = PUBLICACAO.versao;
// Versão e textos fictícios, só para o teste.
const VERSAO = "versao-de-teste";
const texto = "# Documento de exemplo\n\nParágrafo de exemplo.";
const publicarTextos = ({ versao = VERSAO, termos = texto, privacidade = texto } = {}) => {
  PUBLICACAO.versao = versao;
  DOCUMENTOS.termos.texto = termos;
  DOCUMENTOS.privacidade.texto = privacidade;
};

// Servidor de mentira: responde ao cadastro e ao login e guarda o que foi enviado.
const servidor = (resposta = {}, status = 201) => {
  const corpos = [];
  vi.stubGlobal("fetch", vi.fn(async (url, opcoes) => {
    const doCadastro = String(url).endsWith("/auth/register");
    if (doCadastro) corpos.push(JSON.parse(opcoes.body));
    const codigo = doCadastro ? status : 200;
    return {
      ok: codigo < 400,
      status: codigo,
      headers: new Headers(),
      json: async () => (doCadastro ? resposta : { access_token: "x", user: {} }),
    };
  }));
  return corpos;
};

const renderizar = (aba = "signup") =>
  render(
    <MemoryRouter initialEntries={[`/login?tab=${aba}`]}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/perfil" element={<p>Entrou no perfil</p>} />
      </Routes>
    </MemoryRouter>,
  );

const escrever = (rotulo, value) =>
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value } });
const preencher = () => {
  escrever("Nome completo", "Pessoa de Exemplo");
  escrever("E-mail", "exemplo@exemplo.com");
  escrever("Senha", "exemplo123");
};
const caixa = () => screen.getByRole("checkbox", { name: /Aceito os/ });
const criar = () => fireEvent.click(screen.getByRole("button", { name: "Criar conta grátis" }));
const digitadoContinua = () => {
  expect(screen.getByLabelText("Nome completo")).toHaveValue("Pessoa de Exemplo");
  expect(screen.getByLabelText("E-mail")).toHaveValue("exemplo@exemplo.com");
  expect(screen.getByLabelText("Senha")).toHaveValue("exemplo123");
};

beforeEach(() => {
  localStorage.clear();
  toastErro.mockClear();
});
afterEach(() => {
  Object.assign(DOCUMENTOS, structuredClone(original));
  PUBLICACAO.versao = versaoOriginal;
  vi.unstubAllGlobals();
});

describe("Criar conta: Termos e Política de Privacidade", () => {
  it.each([
    [/^Termos$/, "/termos"],
    [/^Política de Privacidade$/, "/privacidade"],
  ])("link %s abre em outra aba sem marcar a caixa nem apagar o digitado", (nome, destino) => {
    renderizar();
    preencher();
    const link = screen.getByRole("link", { name: nome });

    expect(link).toHaveAttribute("href", destino);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link).toHaveAccessibleDescription("Abre em nova aba");
    expect(caixa()).not.toBeChecked();
    fireEvent.click(link);
    expect(caixa()).not.toBeChecked();
    digitadoContinua();
  });

  it("sem aceitar, o erro aparece ligado à caixa e nada é enviado", () => {
    const corpos = servidor();
    renderizar();
    preencher();
    criar();

    expect(caixa()).toHaveAttribute("aria-invalid", "true");
    expect(caixa()).toHaveAccessibleDescription("Aceite os Termos para criar sua conta.");
    expect(corpos).toHaveLength(0);
  });

  it.each([
    ["sem versão e sem textos", { versao: "", termos: "", privacidade: "" }],
    ["com versão e sem textos", { termos: "", privacidade: "" }],
    ["com um texto só", { privacidade: "" }],
    ["com textos e sem versão", { versao: "" }],
    ["com dado por preencher no texto", { termos: "Fale com {EMAIL}." }],
    ["com marca de trabalho no texto", { privacidade: "# Título\n\nPrazo [CONFIRMAR]." }],
  ])("%s, o cadastro funciona como hoje e não envia o aceite", async (_caso, textos) => {
    publicarTextos(textos);
    const corpos = servidor();
    renderizar();
    preencher();
    fireEvent.click(caixa());
    criar();

    await screen.findByText("Entrou no perfil");
    expect(corpos[0]).toMatchObject({ email: "exemplo@exemplo.com", senha: "exemplo123" });
    expect(corpos[0]).not.toHaveProperty("aceita_termos");
    expect(corpos[0]).not.toHaveProperty("versao_termos");
  });

  it("com versão final, envia o aceite como booleano e a versão", async () => {
    publicarTextos();
    const corpos = servidor();
    renderizar();
    preencher();
    fireEvent.click(caixa());
    criar();

    await screen.findByText("Entrou no perfil");
    expect(corpos[0]).toMatchObject({ aceita_termos: true, versao_termos: VERSAO });
  });

  it("com os textos que estão no repositório, envia o aceite com a versão 1.0", async () => {
    const corpos = servidor();
    renderizar();
    preencher();
    fireEvent.click(caixa());
    criar();

    await screen.findByText("Entrou no perfil");
    expect(corpos[0]).toEqual({
      nome: "Pessoa de Exemplo",
      email: "exemplo@exemplo.com",
      senha: "exemplo123",
      telefone: null,
      aceita_termos: true,
      versao_termos: "1.0",
    });
  });

  it("servidor que ainda não conhece o aceite e ignora os dois campos: a conta é criada do mesmo jeito", async () => {
    // Resposta igual à do servidor atual: só os dados da conta, sem nada do aceite.
    const corpos = servidor({ id: 1, nome: "Pessoa de Exemplo", email: "exemplo@exemplo.com" }, 201);
    renderizar();
    preencher();
    fireEvent.click(caixa());
    criar();

    await screen.findByText("Entrou no perfil");
    expect(corpos).toHaveLength(1);
    expect(toastErro).not.toHaveBeenCalled();
  });

  it("servidor que recusa campo que não conhece: a tela avisa, não trava e guarda o digitado", async () => {
    servidor({ detail: [{ type: "extra_forbidden", loc: ["body", "aceita_termos"], msg: "Extra inputs are not permitted" }] }, 422);
    renderizar();
    preencher();
    fireEvent.click(caixa());
    criar();

    await waitFor(() =>
      expect(toastErro).toHaveBeenCalledWith("Não foi possível continuar", {
        description: "Extra inputs are not permitted",
      }),
    );
    expect(screen.queryByText("Entrou no perfil")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Criar conta grátis" })).toBeEnabled();
    expect(caixa()).toBeChecked();
    digitadoContinua();
  });

  it.each([
    "Para criar sua conta, aceite os Termos de Uso e a Política de Privacidade.",
    "Não foi possível confirmar a versão dos Termos de Uso e da Política de Privacidade. Atualize a página e aceite de novo.",
  ])("recusa do servidor aparece junto da caixa: %s", async (frase) => {
    publicarTextos();
    servidor({ detail: frase }, 422);
    renderizar();
    preencher();
    fireEvent.click(caixa());
    criar();

    await waitFor(() => expect(caixa()).toHaveAccessibleDescription(frase));
    expect(caixa()).toHaveAttribute("aria-invalid", "true");
    expect(toastErro).toHaveBeenCalledWith("Não foi possível continuar", { description: frase });
    digitadoContinua();
    // Mexer na caixa limpa o erro.
    fireEvent.click(caixa());
    expect(screen.queryByText(frase)).not.toBeInTheDocument();
  });

  it("outro erro do servidor não vai para a caixa", async () => {
    const frase = "Já existe um usuário cadastrado com este e-mail.";
    servidor({ detail: frase }, 400);
    renderizar();
    preencher();
    fireEvent.click(caixa());
    criar();

    await waitFor(() => expect(toastErro).toHaveBeenCalled());
    expect(caixa()).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByText(frase)).not.toBeInTheDocument();
  });

  it("a aba Entrar não ganha caixa nem links", () => {
    renderizar("login");

    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Termos|Privacidade/ })).not.toBeInTheDocument();
  });
});
