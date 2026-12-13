import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import GoogleLogin from "./GoogleLogin";
import { authService } from "@/services/api";

vi.mock("@/services/api", () => ({
  authService: { google: vi.fn() },
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}));

// Comprovante de mentira: o Google é simulado, nada sai para a internet.
const COMPROVANTE = "comprovante-de-teste-do-google";
const CLIENT_ID = "cliente-de-teste.apps.googleusercontent.com";

const erroDoServidor = (status, mensagem) => Object.assign(new Error(mensagem), { status });

const renderizar = () =>
  render(
    <MemoryRouter initialEntries={["/login"]}>
      <Routes>
        <Route path="/login" element={<GoogleLogin />} />
        <Route path="/perfil" element={<p>Tela do perfil</p>} />
      </Routes>
    </MemoryRouter>,
  );

const googleDeMentira = () => {
  const id = { initialize: vi.fn(), renderButton: vi.fn(), prompt: vi.fn() };
  window.google = { accounts: { id } };
  return id;
};

// Faz o papel do Google devolvendo o comprovante depois do clique no botão oficial.
const entregarComprovante = async (id, resposta = { credential: COMPROVANTE }) => {
  await waitFor(() => expect(id.initialize).toHaveBeenCalled());
  const { callback } = id.initialize.mock.calls[0][0];
  await act(async () => {
    await callback(resposta);
  });
};

const ligar = () => {
  vi.stubEnv("VITE_GOOGLE_LOGIN", "true");
  vi.stubEnv("VITE_GOOGLE_CLIENT_ID", CLIENT_ID);
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllEnvs();
  delete window.google;
  document.querySelectorAll('script[src*="accounts.google.com"]').forEach((s) => s.remove());
});

describe("<GoogleLogin /> desligado", () => {
  it("sem as variáveis, não mostra nada e não busca nada no Google", () => {
    const id = googleDeMentira();
    const { container } = renderizar();

    expect(container).toBeEmptyDOMElement();
    expect(id.initialize).not.toHaveBeenCalled();
    expect(document.querySelector('script[src*="accounts.google.com"]')).toBeNull();
  });

  it("só VITE_GOOGLE_LOGIN, sem o Client ID, continua escondido", () => {
    vi.stubEnv("VITE_GOOGLE_LOGIN", "true");
    vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "");
    const id = googleDeMentira();
    const { container } = renderizar();

    expect(container).toBeEmptyDOMElement();
    expect(id.initialize).not.toHaveBeenCalled();
  });

  it("só o Client ID, sem VITE_GOOGLE_LOGIN=true, continua escondido", () => {
    vi.stubEnv("VITE_GOOGLE_LOGIN", "false");
    vi.stubEnv("VITE_GOOGLE_CLIENT_ID", CLIENT_ID);
    const id = googleDeMentira();
    const { container } = renderizar();

    expect(container).toBeEmptyDOMElement();
    expect(id.initialize).not.toHaveBeenCalled();
  });
});

describe("<GoogleLogin /> ligado", () => {
  beforeEach(ligar);

  it("desenha o botão oficial, sem aviso automático nem entrada automática", async () => {
    const id = googleDeMentira();
    renderizar();

    await waitFor(() => expect(id.renderButton).toHaveBeenCalled());
    expect(id.initialize).toHaveBeenCalledWith(
      expect.objectContaining({ client_id: CLIENT_ID, auto_select: false }),
    );
    expect(id.renderButton.mock.calls[0][0]).toBe(screen.getByTestId("google-botao"));
    expect(id.renderButton.mock.calls[0][1]).toEqual(expect.objectContaining({ locale: "pt-BR" }));
    expect(id.prompt).not.toHaveBeenCalled();
    expect(screen.getByText(/ou continue com/i)).toBeInTheDocument();
  });

  it("busca o botão no endereço oficial e avisa quando ele não carrega", async () => {
    renderizar();

    const script = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    expect(script).not.toBeNull();
    act(() => script.onerror(new Event("error")));

    expect(await screen.findByText(/Não foi possível carregar a entrada com Google/i)).toBeInTheDocument();
    expect(authService.google).not.toHaveBeenCalled();
  });

  it("conta já ligada: entra e vai para o perfil", async () => {
    const id = googleDeMentira();
    authService.google.mockResolvedValue({ status: "ok", access_token: "sessao", user: { id: 1 } });
    renderizar();

    await entregarComprovante(id);

    expect(authService.google).toHaveBeenCalledWith({ credential: COMPROVANTE });
    expect(await screen.findByText("Tela do perfil")).toBeInTheDocument();
  });

  it("resposta sem comprovante não chama o servidor", async () => {
    const id = googleDeMentira();
    renderizar();

    await entregarComprovante(id, {});

    expect(authService.google).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalled();
  });

  it("comprovante recusado: avisa e não abre nenhum passo", async () => {
    const id = googleDeMentira();
    authService.google.mockRejectedValue(
      erroDoServidor(401, "Não foi possível confirmar a sua conta Google. Tente de novo."),
    );
    renderizar();

    await entregarComprovante(id);

    expect(toast.error).toHaveBeenCalledWith("Não foi possível entrar com o Google", {
      description: "Não foi possível confirmar a sua conta Google. Tente de novo.",
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByText("Tela do perfil")).not.toBeInTheDocument();
  });

  it("servidor com a entrada desligada (404): avisa para usar e-mail e senha", async () => {
    const id = googleDeMentira();
    authService.google.mockRejectedValue(erroDoServidor(404, "Not Found"));
    renderizar();

    await entregarComprovante(id);

    expect(toast.error).toHaveBeenCalledWith("Não foi possível entrar com o Google", {
      description: "A entrada com Google não está disponível agora. Use e-mail e senha.",
    });
  });

  it("conta nova: pede data de nascimento e os dois aceites antes de criar", async () => {
    const user = userEvent.setup();
    const id = googleDeMentira();
    authService.google.mockResolvedValueOnce({ status: "cadastro", email: "nova@exemplo.com", nome: "Nova" });
    renderizar();
    await entregarComprovante(id);

    const janela = await screen.findByRole("dialog");
    expect(janela).toHaveTextContent("nova@exemplo.com");
    const termos = screen.getByRole("checkbox", { name: /Termos de Uso/i });
    const privacidade = screen.getByRole("checkbox", { name: /Política de Privacidade/i });
    expect(termos).not.toBeChecked();
    expect(privacidade).not.toBeChecked();
    expect(screen.getByRole("link", { name: "Termos de Uso" })).toHaveAttribute("href", "/termos");
    expect(screen.getByRole("link", { name: "Política de Privacidade" })).toHaveAttribute("href", "/privacidade");

    // Sem nada preenchido, nada é enviado.
    await user.click(screen.getByRole("button", { name: "Criar conta" }));
    expect(screen.getByText("Informe a sua data de nascimento.")).toBeInTheDocument();
    expect(screen.getByText("Marque as duas caixas para criar a conta.")).toBeInTheDocument();
    expect(authService.google).toHaveBeenCalledTimes(1);

    // Só uma caixa marcada também não envia.
    fireEvent.change(screen.getByLabelText("Data de nascimento"), { target: { value: "1990-05-10" } });
    await user.click(termos);
    await user.click(screen.getByRole("button", { name: "Criar conta" }));
    expect(authService.google).toHaveBeenCalledTimes(1);

    authService.google.mockResolvedValueOnce({ status: "ok", access_token: "sessao", user: { id: 2 } });
    await user.click(privacidade);
    await user.click(screen.getByRole("button", { name: "Criar conta" }));

    expect(authService.google).toHaveBeenLastCalledWith({
      credential: COMPROVANTE,
      dataNascimento: "1990-05-10",
      aceiteTermos: true,
      aceitePrivacidade: true,
    });
    expect(await screen.findByText("Tela do perfil")).toBeInTheDocument();
  });

  it("conta nova de menor de 18: mostra a recusa do servidor e não entra", async () => {
    const user = userEvent.setup();
    const id = googleDeMentira();
    authService.google.mockResolvedValueOnce({ status: "cadastro", email: "nova@exemplo.com", nome: "Nova" });
    renderizar();
    await entregarComprovante(id);
    await screen.findByRole("dialog");

    authService.google.mockRejectedValueOnce(
      erroDoServidor(400, "É preciso ter 18 anos ou mais para criar uma conta."),
    );
    fireEvent.change(screen.getByLabelText("Data de nascimento"), { target: { value: "2015-01-01" } });
    await user.click(screen.getByRole("checkbox", { name: /Termos de Uso/i }));
    await user.click(screen.getByRole("checkbox", { name: /Política de Privacidade/i }));
    await user.click(screen.getByRole("button", { name: "Criar conta" }));

    expect(await screen.findByText("É preciso ter 18 anos ou mais para criar uma conta.")).toBeInTheDocument();
    expect(screen.getByLabelText("Data de nascimento")).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByText("Tela do perfil")).not.toBeInTheDocument();
  });

  it("e-mail que já tem conta: só liga com a senha do LivePet", async () => {
    const user = userEvent.setup();
    const id = googleDeMentira();
    authService.google.mockResolvedValueOnce({ status: "ligar", email: "tutor@exemplo.com" });
    renderizar();
    await entregarComprovante(id);

    const janela = await screen.findByRole("dialog");
    expect(janela).toHaveTextContent("tutor@exemplo.com");
    const senha = screen.getByLabelText("Senha do LivePet");
    expect(senha).toHaveAttribute("type", "password");

    // Sem senha, nada é enviado.
    await user.click(screen.getByRole("button", { name: "Ligar e entrar" }));
    expect(screen.getByText("Digite a senha do LivePet.")).toBeInTheDocument();
    expect(authService.google).toHaveBeenCalledTimes(1);

    // Senha errada: o aviso fica no campo e a conta não é aberta.
    authService.google.mockRejectedValueOnce(erroDoServidor(401, "Senha incorreta."));
    await user.type(senha, "errada1");
    await user.click(screen.getByRole("button", { name: "Ligar e entrar" }));
    expect(await screen.findByText("Senha incorreta.")).toBeInTheDocument();
    expect(screen.queryByText("Tela do perfil")).not.toBeInTheDocument();

    authService.google.mockResolvedValueOnce({ status: "ok", access_token: "sessao", user: { id: 3 } });
    await user.clear(senha);
    await user.type(senha, "certa123");
    await user.click(screen.getByRole("button", { name: "Ligar e entrar" }));

    expect(authService.google).toHaveBeenLastCalledWith({ credential: COMPROVANTE, senha: "certa123" });
    expect(await screen.findByText("Tela do perfil")).toBeInTheDocument();
  });

  it("conta ligada a outro Google (409): fecha o passo e mostra o aviso do servidor", async () => {
    const user = userEvent.setup();
    const id = googleDeMentira();
    authService.google.mockResolvedValueOnce({ status: "ligar", email: "tutor@exemplo.com" });
    renderizar();
    await entregarComprovante(id);
    await screen.findByRole("dialog");

    authService.google.mockRejectedValueOnce(
      erroDoServidor(409, "Esta conta já está ligada a outra conta Google. Fale com o suporte."),
    );
    await user.type(screen.getByLabelText("Senha do LivePet"), "certa123");
    await user.click(screen.getByRole("button", { name: "Ligar e entrar" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(toast.error).toHaveBeenCalledWith("Não foi possível entrar com o Google", {
      description: "Esta conta já está ligada a outra conta Google. Fale com o suporte.",
    });
  });

  it("cancelar descarta o comprovante: nada fica guardado no navegador nem no console", async () => {
    const user = userEvent.setup();
    const logs = [vi.spyOn(console, "log"), vi.spyOn(console, "info"), vi.spyOn(console, "debug")];
    const id = googleDeMentira();
    authService.google.mockResolvedValueOnce({ status: "ligar", email: "tutor@exemplo.com" });
    renderizar();
    await entregarComprovante(id);
    await screen.findByRole("dialog");

    await user.type(screen.getByLabelText("Senha do LivePet"), "certa123");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    const guardado = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
    expect(guardado).not.toContain(COMPROVANTE);
    expect(guardado).not.toContain("certa123");
    logs.forEach((log) => {
      expect(JSON.stringify(log.mock.calls)).not.toContain(COMPROVANTE);
      log.mockRestore();
    });
    expect(authService.google).toHaveBeenCalledTimes(1);
  });
});
