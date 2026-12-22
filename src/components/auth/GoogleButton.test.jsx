import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import GoogleButton from "./GoogleButton";

// ID de exemplo, só para o teste. Não é um ID real do Google.
const ID_EXEMPLO = "id-de-exemplo.apps.googleusercontent.com";
const SRC = "https://accounts.google.com/gsi/client";

// Google de mentira: nada sai do computador. Um objeto novo por teste.
const ligarGoogle = () => {
  window.google = {
    accounts: { id: { initialize: vi.fn(), renderButton: vi.fn(), disableAutoSelect: vi.fn() } },
  };
  return window.google.accounts.id;
};
const scripts = () => [...document.head.querySelectorAll(`script[src="${SRC}"]`)];

beforeEach(() => {
  vi.stubEnv("VITE_GOOGLE_CLIENT_ID", ID_EXEMPLO);
});
afterEach(() => {
  vi.unstubAllEnvs();
  delete window.google;
  scripts().forEach((s) => s.remove());
});

describe("<GoogleButton />", () => {
  it("sem o ID do cliente, não mostra nada e não carrega nada do Google", () => {
    vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "");
    const { container } = render(<GoogleButton onCredential={vi.fn()} />);

    expect(container).toBeEmptyDOMElement();
    expect(scripts()).toHaveLength(0);
  });

  it("pede ao Google o botão padrão Continuar com o Google, em português", async () => {
    const google = ligarGoogle();
    render(<GoogleButton onCredential={vi.fn()} />);

    await waitFor(() => expect(google.renderButton).toHaveBeenCalled());
    const [alvo, opcoes] = google.renderButton.mock.calls[0];
    expect(alvo).toBe(screen.getByTestId("google-botao"));
    expect(opcoes).toMatchObject({
      type: "standard",
      theme: "outline",
      size: "large",
      text: "continue_with",
      locale: "pt-BR",
    });
    expect(Number(opcoes.width)).toBeGreaterThanOrEqual(200);
    expect(Number(opcoes.width)).toBeLessThanOrEqual(400);
    expect(google.initialize.mock.calls[0][0]).toMatchObject({ client_id: ID_EXEMPLO, auto_select: false });
  });

  it("entrega à tela o credential que o Google devolve", async () => {
    const google = ligarGoogle();
    const onCredential = vi.fn();
    render(<GoogleButton onCredential={onCredential} />);
    await waitFor(() => expect(google.renderButton).toHaveBeenCalled());

    google.initialize.mock.calls[0][0].callback({ credential: "credential-de-exemplo" });
    expect(onCredential).toHaveBeenCalledWith("credential-de-exemplo");
  });

  it("bloqueado, o toque não chega ao Google: só avisa o que falta", async () => {
    const google = ligarGoogle();
    const onBloqueado = vi.fn();
    render(<GoogleButton bloqueado onBloqueado={onBloqueado} onCredential={vi.fn()} />);
    await waitFor(() => expect(google.renderButton).toHaveBeenCalled());

    const alvo = screen.getByTestId("google-botao");
    expect(alvo).toHaveAttribute("inert");
    expect(alvo).toHaveAttribute("aria-hidden", "true");

    const capa = screen.getByRole("button", { name: "Continuar com o Google" });
    expect(capa).toHaveAccessibleDescription("Marque a caixa de aceite para liberar o Google.");
    fireEvent.click(capa);
    expect(onBloqueado).toHaveBeenCalledTimes(1);
  });

  it("liberado, não há capa nem aviso por cima do botão do Google", async () => {
    const google = ligarGoogle();
    render(<GoogleButton onCredential={vi.fn()} />);
    await waitFor(() => expect(google.renderButton).toHaveBeenCalled());

    expect(screen.getByTestId("google-botao")).not.toHaveAttribute("inert");
    expect(screen.queryByRole("button", { name: "Continuar com o Google" })).not.toBeInTheDocument();
    expect(screen.queryByText("Marque a caixa de aceite para liberar o Google.")).not.toBeInTheDocument();
  });

  it("ocupado, avisa que está conferindo a conta e trava o botão", async () => {
    const google = ligarGoogle();
    render(<GoogleButton ocupado onCredential={vi.fn()} />);
    await waitFor(() => expect(google.renderButton).toHaveBeenCalled());

    expect(await screen.findByText("Conferindo a sua conta Google...")).toBeInTheDocument();
    expect(screen.getByTestId("google-botao")).toHaveAttribute("inert");
  });

  it("mostra o erro recebido da tela", async () => {
    ligarGoogle();
    render(<GoogleButton erro="Não foi possível entrar com o Google. Tente de novo." onCredential={vi.fn()} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível entrar com o Google. Tente de novo.",
    );
  });

  it("se o código do Google não carrega, a tela continua de pé e deixa tentar de novo", async () => {
    render(<GoogleButton onCredential={vi.fn()} />);
    await waitFor(() => expect(scripts()).toHaveLength(1));
    scripts()[0].onerror();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível carregar a entrada com Google. Use e-mail e senha.",
    );

    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(scripts()).toHaveLength(1));
    const google = ligarGoogle();
    scripts()[0].onload();
    await waitFor(() => expect(google.renderButton).toHaveBeenCalled());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
