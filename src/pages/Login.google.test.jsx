import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Login from "./Login";
import { PUBLICACAO } from "@/content/legal";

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

// Tudo aqui é de exemplo: ID, credential, pessoa e servidor de mentira. Nada fala com o Google.
const ID_EXEMPLO = "id-de-exemplo.apps.googleusercontent.com";
const CREDENTIAL = "credential-de-exemplo";
const PEDE_ACEITE = "Para criar sua conta, aceite os Termos de Uso e a Política de Privacidade.";
const FALTA_ACEITE = "Aceite os Termos para criar sua conta.";

const responder = (status, corpo) => ({
  ok: status < 400,
  status,
  headers: new Headers(),
  json: async () => corpo,
});
const ENTROU = responder(200, { access_token: "token-de-exemplo", token_type: "bearer", user: { id: 7 } });
const SEM_ACEITE = responder(422, { detail: PEDE_ACEITE, codigo: "aceite_termos_obrigatorio" });

// Servidor de mentira: guarda os pedidos ao /auth/google e responde na ordem dada.
const servidor = (...respostas) => {
  const corpos = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url, opcoes = {}) => {
      if (!String(url).endsWith("/api/v1/auth/google")) throw new Error(`pedido inesperado: ${url}`);
      corpos.push(JSON.parse(opcoes.body));
      const resposta = respostas[Math.min(corpos.length, respostas.length) - 1];
      if (resposta instanceof Error) throw resposta;
      return resposta;
    }),
  );
  return corpos;
};

const ligarGoogle = () => {
  window.google = {
    accounts: { id: { initialize: vi.fn(), renderButton: vi.fn(), disableAutoSelect: vi.fn() } },
  };
  return window.google.accounts.id;
};

// O perfil de verdade abre a janela de exclusão quando chega com este aviso da tela de entrar.
const Perfil = () => {
  const { state } = useLocation();
  return <p>{state?.excluirConta ? "Entrou no perfil, com a exclusão aberta" : "Entrou no perfil"}</p>;
};

const renderizar = (aba = "login", state) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: "/login", search: `?tab=${aba}`, state }]}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/perfil" element={<Perfil />} />
        <Route path="/" element={<p>Tela inicial</p>} />
      </Routes>
    </MemoryRouter>,
  );

// A tela está pronta quando o botão do Google foi desenhado.
const telaPronta = async (google) => {
  await waitFor(() => expect(google.renderButton).toHaveBeenCalled());
};
// O que o Google faz depois de a pessoa escolher a conta: devolve o credential.
const googleDevolve = async (google, credential = CREDENTIAL) => {
  await act(async () => {
    google.initialize.mock.calls[0][0].callback({ credential });
  });
};
const caixaDoCadastro = () => screen.getByRole("checkbox", { name: /Aceito os/ });
const pedidoDeAceite = () => screen.findByRole("group", { name: PEDE_ACEITE });

beforeEach(() => {
  localStorage.clear();
  toastErro.mockClear();
  vi.stubEnv("VITE_GOOGLE_CLIENT_ID", ID_EXEMPLO);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  delete window.google;
  document.head.querySelectorAll('script[src^="https://accounts.google.com"]').forEach((s) => s.remove());
});

describe("Entrar e Criar conta com o Google", () => {
  it.each(["login", "signup"])("sem o ID do cliente, a aba %s não mostra o Google e não carrega nada dele", (aba) => {
    vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "");
    renderizar(aba);

    expect(screen.queryByTestId("google-entrada")).not.toBeInTheDocument();
    expect(document.head.querySelector('script[src^="https://accounts.google.com"]')).toBeNull();
    expect(screen.getByLabelText("E-mail")).toBeInTheDocument();
  });

  it.each(["login", "signup"])("com o ID do cliente, a aba %s mostra o botão do Google", async (aba) => {
    const google = ligarGoogle();
    renderizar(aba);
    await telaPronta(google);

    expect(screen.getByTestId("google-entrada")).toBeInTheDocument();
    expect(google.renderButton.mock.calls[0][1]).toMatchObject({ text: "continue_with" });
  });

  it("Entrar: envia só o credential e leva ao perfil", async () => {
    const google = ligarGoogle();
    const corpos = servidor(ENTROU);
    renderizar("login");
    await telaPronta(google);

    await googleDevolve(google);

    expect(await screen.findByText("Entrou no perfil")).toBeInTheDocument();
    expect(corpos).toEqual([{ credential: CREDENTIAL }]);
    expect(localStorage.getItem("livepet_access_token")).toBe("token-de-exemplo");
  });

  it("Criar conta: sem a caixa marcada, o Google fica travado e o toque mostra o que falta", async () => {
    const google = ligarGoogle();
    const corpos = servidor(ENTROU);
    renderizar("signup");
    await telaPronta(google);

    expect(screen.getByTestId("google-botao")).toHaveAttribute("inert");
    fireEvent.click(screen.getByRole("button", { name: "Continuar com o Google" }));

    expect(caixaDoCadastro()).toHaveAttribute("aria-invalid", "true");
    expect(caixaDoCadastro()).toHaveAccessibleDescription(FALTA_ACEITE);
    expect(caixaDoCadastro()).toHaveFocus();
    expect(corpos).toHaveLength(0);
  });

  it("Criar conta: credential que chega sem a caixa marcada é descartado", async () => {
    const google = ligarGoogle();
    const corpos = servidor(ENTROU);
    renderizar("signup");
    await telaPronta(google);

    await googleDevolve(google);

    expect(corpos).toHaveLength(0);
    expect(caixaDoCadastro()).toHaveAccessibleDescription(FALTA_ACEITE);
    expect(screen.queryByText("Entrou no perfil")).not.toBeInTheDocument();
  });

  it("Criar conta: com a caixa marcada, libera o Google e envia o aceite com a versão dos textos", async () => {
    const google = ligarGoogle();
    const corpos = servidor(ENTROU);
    renderizar("signup");
    await telaPronta(google);

    fireEvent.click(caixaDoCadastro());
    expect(screen.getByTestId("google-botao")).not.toHaveAttribute("inert");
    expect(screen.queryByRole("button", { name: "Continuar com o Google" })).not.toBeInTheDocument();
    await googleDevolve(google);

    expect(await screen.findByText("Entrou no perfil")).toBeInTheDocument();
    expect(corpos).toEqual([{ credential: CREDENTIAL, aceita_termos: true, versao_termos: PUBLICACAO.versao }]);
  });

  it("Entrar com conta nova: fica na aba Entrar, mostra a caixa de aceite com os links e não reenvia sozinho", async () => {
    const google = ligarGoogle();
    const corpos = servidor(SEM_ACEITE, ENTROU);
    renderizar("login");
    await telaPronta(google);

    await googleDevolve(google);
    const pedido = await pedidoDeAceite();

    expect(screen.getByRole("button", { name: "Entrar", pressed: true })).toBeInTheDocument();
    expect(screen.queryByLabelText("Nome completo")).not.toBeInTheDocument();
    const caixa = within(pedido).getByRole("checkbox", { name: /Aceito os/ });
    expect(caixa).not.toBeChecked();
    expect(caixa).toHaveFocus();
    for (const [nome, destino] of [
      ["Termos", "/termos"],
      ["Política de Privacidade", "/privacidade"],
    ]) {
      const link = within(pedido).getByRole("link", { name: nome });
      expect(link).toHaveAttribute("href", destino);
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
      expect(link).toHaveAccessibleDescription("Abre em nova aba");
    }
    // O pedido de aceite não é um erro: nada de aviso vermelho.
    expect(toastErro).not.toHaveBeenCalled();
    expect(corpos).toEqual([{ credential: CREDENTIAL }]);
  });

  it("Entrar com conta nova: sem marcar a caixa, Aceitar e criar conta não envia nada", async () => {
    const google = ligarGoogle();
    const corpos = servidor(SEM_ACEITE, ENTROU);
    renderizar("login");
    await telaPronta(google);
    await googleDevolve(google);
    const pedido = await pedidoDeAceite();

    fireEvent.click(within(pedido).getByRole("button", { name: "Aceitar e criar conta" }));

    const caixa = within(pedido).getByRole("checkbox", { name: /Aceito os/ });
    expect(caixa).toHaveAttribute("aria-invalid", "true");
    expect(caixa).toHaveAccessibleDescription(FALTA_ACEITE);
    expect(corpos).toHaveLength(1);
  });

  it("Entrar com conta nova: com a caixa marcada, reenvia o mesmo credential com o aceite e entra", async () => {
    const google = ligarGoogle();
    const corpos = servidor(SEM_ACEITE, ENTROU);
    renderizar("login");
    await telaPronta(google);
    await googleDevolve(google);
    const pedido = await pedidoDeAceite();

    fireEvent.click(within(pedido).getByRole("checkbox", { name: /Aceito os/ }));
    fireEvent.click(within(pedido).getByRole("button", { name: "Aceitar e criar conta" }));

    expect(await screen.findByText("Entrou no perfil")).toBeInTheDocument();
    expect(corpos).toEqual([
      { credential: CREDENTIAL },
      { credential: CREDENTIAL, aceita_termos: true, versao_termos: PUBLICACAO.versao },
    ]);
  });

  it("Entrar com conta nova: Agora não desiste, nada mais é enviado e o botão do Google volta", async () => {
    const google = ligarGoogle();
    const corpos = servidor(SEM_ACEITE, ENTROU);
    renderizar("login");
    await telaPronta(google);
    await googleDevolve(google);
    const pedido = await pedidoDeAceite();

    fireEvent.click(within(pedido).getByRole("button", { name: "Agora não" }));

    expect(screen.queryByTestId("google-aceite")).not.toBeInTheDocument();
    expect(await screen.findByTestId("google-entrada")).toBeInTheDocument();
    expect(corpos).toHaveLength(1);
  });

  it("Entrar com conta nova: trocar de aba também desiste do pedido de aceite", async () => {
    const google = ligarGoogle();
    const corpos = servidor(SEM_ACEITE, ENTROU);
    renderizar("login");
    await telaPronta(google);
    await googleDevolve(google);
    await pedidoDeAceite();

    fireEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    expect(screen.queryByTestId("google-aceite")).not.toBeInTheDocument();
    expect(corpos).toHaveLength(1);
  });

  it("Entrar com conta nova: se o servidor recusar a identificação no reenvio, pede para tocar no Google de novo", async () => {
    const google = ligarGoogle();
    const recusa = "Não foi possível entrar com o Google. Tente de novo.";
    servidor(SEM_ACEITE, responder(401, { detail: recusa }));
    renderizar("login");
    await telaPronta(google);
    await googleDevolve(google);
    const pedido = await pedidoDeAceite();

    fireEvent.click(within(pedido).getByRole("checkbox", { name: /Aceito os/ }));
    fireEvent.click(within(pedido).getByRole("button", { name: "Aceitar e criar conta" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(recusa);
    expect(screen.queryByTestId("google-aceite")).not.toBeInTheDocument();
    expect(screen.getByTestId("google-entrada")).toBeInTheDocument();
    expect(screen.queryByText("Entrou no perfil")).not.toBeInTheDocument();
  });

  it("Entrar com conta nova: falha de internet no reenvio mantém o pedido de aceite para tentar de novo", async () => {
    const google = ligarGoogle();
    // Em desenvolvimento a chamada é repetida uma vez em outro endereço: as duas ficam sem internet.
    const corpos = servidor(SEM_ACEITE, new TypeError("Failed to fetch"), new TypeError("Failed to fetch"));
    renderizar("login");
    await telaPronta(google);
    await googleDevolve(google);
    const pedido = await pedidoDeAceite();
    const caixa = within(pedido).getByRole("checkbox", { name: /Aceito os/ });

    fireEvent.click(caixa);
    fireEvent.click(within(pedido).getByRole("button", { name: "Aceitar e criar conta" }));

    await waitFor(() => expect(toastErro).toHaveBeenCalled());
    expect(screen.getByTestId("google-aceite")).toBeInTheDocument();
    expect(caixa).toBeChecked();
    expect(corpos.length).toBeGreaterThanOrEqual(2);
  });

  it("Entrar: Google recusado mostra o erro perto do botão e a tela continua de pé", async () => {
    const google = ligarGoogle();
    const recusa = "Não foi possível entrar com o Google. Tente de novo.";
    servidor(responder(401, { detail: recusa }));
    renderizar("login");
    await telaPronta(google);

    await googleDevolve(google);

    expect(await screen.findByRole("alert")).toHaveTextContent(recusa);
    expect(screen.getByLabelText("E-mail")).toBeInTheDocument();
    expect(localStorage.getItem("livepet_access_token")).toBeNull();
  });
});

describe("E-mail que já tem conta no LivePet", () => {
  const TEM_SENHA = "Este e-mail já tem conta com senha. Entre com e-mail e senha.";
  const EM_USO = "Este e-mail já está em uso por outra conta.";

  it("Entrar: conta com senha mostra a frase do servidor no alto e leva para e-mail e senha", async () => {
    const google = ligarGoogle();
    const corpos = servidor(responder(409, { detail: TEM_SENHA, codigo: "conta_com_senha" }));
    renderizar("login");
    await telaPronta(google);

    await googleDevolve(google);

    expect(await screen.findByRole("alert")).toHaveTextContent(TEM_SENHA);
    expect(screen.getByLabelText("E-mail")).toHaveFocus();
    expect(screen.getByRole("button", { name: "Entrar", pressed: true })).toBeInTheDocument();
    expect(toastErro).toHaveBeenCalledWith("Não foi possível continuar", { description: TEM_SENHA });
    // Nada entra sozinho nem é reenviado.
    expect(corpos).toHaveLength(1);
    expect(localStorage.getItem("livepet_access_token")).toBeNull();
    expect(screen.queryByText("Entrou no perfil")).not.toBeInTheDocument();
  });

  it("Criar conta: conta com senha troca para a aba Entrar, com a frase do servidor", async () => {
    const google = ligarGoogle();
    servidor(responder(409, { detail: TEM_SENHA, codigo: "conta_com_senha" }));
    renderizar("signup");
    await telaPronta(google);
    fireEvent.click(caixaDoCadastro());

    await googleDevolve(google);

    expect(await screen.findByRole("alert")).toHaveTextContent(TEM_SENHA);
    expect(screen.getByRole("button", { name: "Entrar", pressed: true })).toBeInTheDocument();
    expect(screen.queryByLabelText("Nome completo")).not.toBeInTheDocument();
    expect(screen.getByLabelText("E-mail")).toHaveFocus();
  });

  it("a frase some quando a pessoa troca de aba", async () => {
    const google = ligarGoogle();
    servidor(responder(409, { detail: TEM_SENHA, codigo: "conta_com_senha" }));
    renderizar("login");
    await telaPronta(google);
    await googleDevolve(google);
    await screen.findByRole("alert");

    fireEvent.click(screen.getByRole("button", { name: "Criar conta", pressed: false }));

    expect(screen.queryByText(TEM_SENHA)).not.toBeInTheDocument();
  });

  it("e-mail em uso por outra conta Google: mostra a frase do servidor perto do botão e fica na mesma aba", async () => {
    const google = ligarGoogle();
    servidor(responder(409, { detail: EM_USO, codigo: "email_em_uso" }));
    renderizar("login");
    await telaPronta(google);

    await googleDevolve(google);

    expect(await screen.findByRole("alert")).toHaveTextContent(EM_USO);
    expect(screen.getByLabelText("E-mail")).not.toHaveFocus();
    expect(localStorage.getItem("livepet_access_token")).toBeNull();
  });
});

describe("Entrar de novo para excluir a conta", () => {
  const VOLTA = { from: { pathname: "/perfil" }, voltarParaExcluir: true };
  const PEDE_ENTRAR = "Por segurança, entre de novo para excluir a conta.";

  it("mostra o motivo no alto da aba Entrar e, depois de entrar, volta ao perfil com a exclusão aberta", async () => {
    const google = ligarGoogle();
    servidor(ENTROU);
    renderizar("login", VOLTA);
    await telaPronta(google);

    expect(screen.getByRole("status")).toHaveTextContent(PEDE_ENTRAR);

    await googleDevolve(google);

    expect(await screen.findByText("Entrou no perfil, com a exclusão aberta")).toBeInTheDocument();
  });

  it("quem cria uma conta nova nesse caminho chega ao perfil sem a janela de exclusão", async () => {
    const google = ligarGoogle();
    servidor(SEM_ACEITE, ENTROU);
    renderizar("login", VOLTA);
    await telaPronta(google);
    await googleDevolve(google);
    const pedido = await pedidoDeAceite();
    fireEvent.click(within(pedido).getByRole("checkbox"));
    fireEvent.click(within(pedido).getByRole("button", { name: "Aceitar e criar conta" }));

    expect(await screen.findByText("Entrou no perfil")).toBeInTheDocument();
  });

  it("sem esse motivo, a tela de entrar não mostra recado e leva ao perfil como sempre", async () => {
    const google = ligarGoogle();
    servidor(ENTROU);
    renderizar("login");
    await telaPronta(google);

    expect(screen.queryByText(PEDE_ENTRAR)).not.toBeInTheDocument();

    await googleDevolve(google);

    expect(await screen.findByText("Entrou no perfil")).toBeInTheDocument();
  });
});

describe("Despedida depois de excluir a conta", () => {
  it("mostra a despedida no lugar do formulário, com o botão Ir para o início", () => {
    vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "");
    renderizar("login", { contaExcluida: true });

    const titulo = screen.getByRole("heading", { name: "Sua conta foi excluída" });
    expect(titulo).toHaveFocus();
    expect(screen.getByText("Pronto. Seus dados saíram do LivePet.")).toBeInTheDocument();
    expect(screen.getByText("Os atendimentos registrados por clínicas continuam com as clínicas.")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Se quiser voltar um dia, é só criar uma conta nova. Ela começa vazia: nada do que foi excluído volta.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("E-mail")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Criar conta" })).not.toBeInTheDocument();

    const inicio = screen.getByRole("link", { name: "Ir para o início" });
    expect(inicio).toHaveAttribute("href", "/");
    fireEvent.click(inicio);
    expect(screen.getByText("Tela inicial")).toBeInTheDocument();
  });

  it("com a entrada com Google ligada, a despedida diz que dá para voltar com o Google", () => {
    renderizar("login", { contaExcluida: true });

    expect(
      screen.getByText(
        "Se quiser voltar um dia, é só criar uma conta nova, inclusive com o Google. Ela começa vazia: nada do que foi excluído volta.",
      ),
    ).toBeInTheDocument();
    // Na despedida não há botão do Google nem nada dele carregado.
    expect(screen.queryByTestId("google-entrada")).not.toBeInTheDocument();
    expect(document.head.querySelector('script[src^="https://accounts.google.com"]')).toBeNull();
  });

  it("a despedida diz por quanto tempo as cópias de segurança guardam o que foi excluído", () => {
    renderizar("login", { contaExcluida: true });

    const frase = screen.getByText(/^Cópias de segurança guardam o que foi excluído/);
    expect(frase).toHaveTextContent(
      "Cópias de segurança guardam o que foi excluído por até 30 dias, só para recuperar o site depois de um problema, e depois são apagadas.",
    );
    // O prazo aparece em destaque e sem sinal de formatação sobrando.
    expect(within(frase).getByText("30 dias").tagName).toBe("STRONG");
    expect(frase.textContent).not.toContain("*");
  });

  it("sem ter excluído a conta, a tela de entrar aparece normal", () => {
    vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "");
    renderizar("login");

    expect(screen.queryByRole("heading", { name: "Sua conta foi excluída" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("E-mail")).toBeInTheDocument();
  });
});
