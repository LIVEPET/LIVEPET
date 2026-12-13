import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Login from "./Login";

// O aviso de senha curta sai por toast. Capturamos a mensagem para checar
// que ela continua chegando ao tutor depois da subida para o zod 4 (#185),
// onde `error.errors` deixou de existir e virou `error.issues`.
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

const renderizar = () =>
  render(
    <MemoryRouter initialEntries={["/login"]}>
      <Login />
    </MemoryRouter>,
  );

beforeEach(() => {
  localStorage.clear();
  toastErro.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
  delete window.google;
});

describe("<Login />", () => {
  it("por padrão, não mostra a entrada com Google nem busca nada no Google", () => {
    renderizar();

    expect(screen.queryByRole("button", { name: /Google/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/ou continue com/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId("google-botao")).not.toBeInTheDocument();
    expect(document.querySelector('script[src*="accounts.google.com"]')).toBeNull();
  });

  it("com as duas variáveis do site, mostra o botão oficial do Google nas duas abas", async () => {
    vi.stubEnv("VITE_GOOGLE_LOGIN", "true");
    vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "cliente-de-teste.apps.googleusercontent.com");
    const id = { initialize: vi.fn(), renderButton: vi.fn(), prompt: vi.fn() };
    window.google = { accounts: { id } };
    renderizar();

    await waitFor(() => expect(id.renderButton).toHaveBeenCalledTimes(1));
    expect(screen.getByText(/ou continue com/i)).toBeInTheDocument();
    // O botão do Google fica fora do formulário de e-mail e senha.
    expect(screen.getByTestId("google-botao").closest("form")).toBeNull();
    expect(id.prompt).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    expect(screen.getByTestId("google-botao")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Crie uma senha")).toBeInTheDocument();
  });

  it("mantém o login com e-mail e senha", () => {
    renderizar();

    expect(screen.getByPlaceholderText("voce@email.com")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Digite sua senha")).toBeInTheDocument();
  });

  it("avisa que a senha é curta em vez de quebrar na validação", async () => {
    renderizar();

    fireEvent.change(screen.getByPlaceholderText("voce@email.com"), {
      target: { value: "tutor@livepet.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("Digite sua senha"), { target: { value: "123" } });
    fireEvent.click(screen.getByRole("button", { name: /Entrar na minha conta/i }));

    await waitFor(() =>
      expect(toastErro).toHaveBeenCalledWith("Senha precisa ter ao menos 6 caracteres"),
    );
  });
});
