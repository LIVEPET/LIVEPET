import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DeleteAccount from "./DeleteAccount";
import { TEXTOS_EXCLUSAO as T } from "./excluirContaTextos";
import { authService } from "@/services/api";

vi.mock("@/services/api", () => ({
  authService: { deleteAccount: vi.fn() },
}));

const onDeleted = vi.fn();
const onSessionEnded = vi.fn();

const renderizar = (nome = "Yasmim Souza") =>
  render(<DeleteAccount nome={nome} onDeleted={onDeleted} onSessionEnded={onSessionEnded} />);

const abrir = () => {
  fireEvent.click(screen.getByRole("button", { name: "Excluir conta" }));
  return screen.getByRole("dialog");
};

const digitar = (texto) =>
  fireEvent.change(screen.getByLabelText(/Para continuar, digite/), { target: { value: texto } });

const irAoPasso2 = () => {
  const janela = abrir();
  digitar("EXCLUIR");
  fireEvent.click(within(janela).getByRole("button", { name: "Continuar" }));
  return janela;
};

const irAoPasso3 = () => {
  const janela = irAoPasso2();
  fireEvent.click(within(janela).getByRole("button", { name: "Confirmar" }));
  return janela;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "");
  authService.deleteAccount.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("<DeleteAccount />", () => {
  it("mostra a seção Excluir conta e nada da janela antes do toque", () => {
    renderizar();

    expect(screen.getByRole("heading", { name: "Excluir conta" })).toBeInTheDocument();
    expect(screen.getByText("Apaga sua conta e os dados dela do LivePet.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(authService.deleteAccount).not.toHaveBeenCalled();
  });

  it("passo 1: diz o que apaga e o que fica, e Continuar só libera com a palavra exata", () => {
    renderizar();
    const janela = abrir();

    expect(within(janela).getByRole("heading", { name: "Excluir sua conta?" })).toHaveFocus();
    expect(within(janela).getByRole("img", { name: "Passo 1 de 3" })).toBeInTheDocument();
    expect(within(janela).getByText(/^Isso apaga a sua conta e tudo que está nela/)).toBeInTheDocument();
    expect(within(janela).getByText("O que não some:")).toBeInTheDocument();
    expect(janela.textContent).not.toContain("*");

    const continuar = within(janela).getByRole("button", { name: "Continuar" });
    expect(continuar).toBeDisabled();

    for (const errado of ["EXCLUI", "excluir", "Excluir", "EXCLUIR!", "EXCLUIR CONTA"]) {
      digitar(errado);
      expect(continuar).toBeDisabled();
    }

    digitar("EXCLUIR");
    expect(continuar).toBeEnabled();
    expect(authService.deleteAccount).not.toHaveBeenCalled();
  });

  it("passo 1: letras minúsculas mostram o aviso da palavra; o começo certo não mostra", () => {
    renderizar();
    const janela = abrir();
    const aviso = within(janela).getByRole("status");
    const campo = screen.getByLabelText(/Para continuar, digite/);

    digitar("EXC");
    expect(aviso).toBeEmptyDOMElement();
    expect(campo).toHaveAttribute("aria-invalid", "false");

    digitar("excluir");
    expect(aviso).toHaveTextContent("Digite a palavra EXCLUIR, em letras maiúsculas.");
    expect(campo).toHaveAttribute("aria-invalid", "true");
  });

  it("passo 1: Enter com a palavra errada não avança; Voltar fecha sem chamar o servidor", () => {
    renderizar();
    const janela = abrir();

    digitar("excluir");
    fireEvent.submit(screen.getByLabelText(/Para continuar, digite/).closest("form"));
    expect(within(janela).getByRole("img", { name: "Passo 1 de 3" })).toBeInTheDocument();

    fireEvent.click(within(janela).getByRole("button", { name: "Voltar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(authService.deleteAccount).not.toHaveBeenCalled();
  });

  it("passo 2: mostra de quem é a conta e o aviso do QR code; Confirmar ainda não exclui", () => {
    renderizar();
    const janela = irAoPasso2();

    expect(within(janela).getByRole("heading", { name: "Confirme a exclusão" })).toHaveFocus();
    expect(within(janela).getByRole("img", { name: "Passo 2 de 3" })).toBeInTheDocument();
    expect(within(janela).getByText("Yasmim Souza")).toBeInTheDocument();
    expect(within(janela).getByText(T.passo2.qr)).toBeInTheDocument();
    // Sem a entrada com Google ligada, a frase do Google não aparece.
    expect(within(janela).queryByText(/Se você entrou com o Google/)).not.toBeInTheDocument();

    fireEvent.click(within(janela).getByRole("button", { name: "Confirmar" }));
    expect(within(janela).getByRole("heading", { name: "Última chance" })).toHaveFocus();
    expect(authService.deleteAccount).not.toHaveBeenCalled();
  });

  it("passo 2: com a entrada com Google ligada, avisa que a conta Google não é excluída", () => {
    vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "id-de-exemplo.apps.googleusercontent.com");
    renderizar();
    const janela = irAoPasso2();

    const frase = within(janela).getByText(/^Se você entrou com o Google/);
    expect(frase).toHaveTextContent("sua conta do Google não é excluída");
    expect(frase.textContent).not.toContain("*");
  });

  it("passo 2: Voltar retorna ao passo 1 com a palavra ainda digitada", () => {
    renderizar();
    const janela = irAoPasso2();

    fireEvent.click(within(janela).getByRole("button", { name: "Voltar" }));

    expect(within(janela).getByRole("img", { name: "Passo 1 de 3" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Para continuar, digite/)).toHaveValue("EXCLUIR");
  });

  it("passo 3: avisa que não dá para desfazer e Não excluir fecha sem chamar o servidor", () => {
    renderizar();
    const janela = irAoPasso3();

    expect(within(janela).getByRole("img", { name: "Passo 3 de 3" })).toBeInTheDocument();
    expect(within(janela).getByText("excluída para sempre")).toBeInTheDocument();
    expect(within(janela).getByText("Não dá para desfazer.")).toBeInTheDocument();

    // Não excluir vem antes do botão que exclui.
    const botoes = within(janela)
      .getAllByRole("button")
      .map((b) => b.textContent);
    expect(botoes.indexOf("Não excluir")).toBeLessThan(botoes.indexOf("Excluir minha conta para sempre"));

    fireEvent.click(within(janela).getByRole("button", { name: "Não excluir" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(authService.deleteAccount).not.toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("só o último botão exclui: chama o servidor uma vez e avisa a tela", async () => {
    renderizar();
    const janela = irAoPasso3();

    fireEvent.click(within(janela).getByRole("button", { name: "Excluir minha conta para sempre" }));

    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(authService.deleteAccount).toHaveBeenCalledTimes(1);
    expect(onSessionEnded).not.toHaveBeenCalled();
  });

  it("enquanto exclui, os botões travam e um segundo toque não repete o pedido", async () => {
    let terminar;
    authService.deleteAccount.mockReturnValue(new Promise((resolve) => (terminar = resolve)));
    renderizar();
    const janela = irAoPasso3();
    const excluir = within(janela).getByRole("button", { name: "Excluir minha conta para sempre" });

    fireEvent.click(excluir);
    fireEvent.click(excluir);

    expect(await within(janela).findByRole("button", { name: "Excluindo a conta..." })).toBeDisabled();
    expect(within(janela).getByRole("button", { name: "Não excluir" })).toBeDisabled();
    expect(within(janela).getByRole("button", { name: "Fechar" })).toBeDisabled();
    expect(authService.deleteAccount).toHaveBeenCalledTimes(1);

    terminar();
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
  });

  it("erro do servidor: mostra a mensagem dele, a janela continua e dá para tentar de novo", async () => {
    const recusa = "Não foi possível excluir a conta agora. Nada foi apagado. Tente de novo.";
    authService.deleteAccount.mockRejectedValueOnce(Object.assign(new Error(recusa), { status: 500 }));
    renderizar();
    const janela = irAoPasso3();

    fireEvent.click(within(janela).getByRole("button", { name: "Excluir minha conta para sempre" }));

    expect(await within(janela).findByRole("alert")).toHaveTextContent(recusa);
    expect(onDeleted).not.toHaveBeenCalled();

    fireEvent.click(within(janela).getByRole("button", { name: "Excluir minha conta para sempre" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(authService.deleteAccount).toHaveBeenCalledTimes(2);
  });

  it("sem internet: não afirma que excluiu nem que não excluiu", async () => {
    authService.deleteAccount.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    renderizar();
    const janela = irAoPasso3();

    fireEvent.click(within(janela).getByRole("button", { name: "Excluir minha conta para sempre" }));

    expect(await within(janela).findByRole("alert")).toHaveTextContent(
      "Não foi possível confirmar a exclusão. Confira a internet e tente de novo.",
    );
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("sessão vencida: fecha a janela e pede para entrar de novo", async () => {
    authService.deleteAccount.mockRejectedValueOnce(
      Object.assign(new Error("Sessão expirada."), { status: 401 }),
    );
    renderizar();
    const janela = irAoPasso3();

    fireEvent.click(within(janela).getByRole("button", { name: "Excluir minha conta para sempre" }));

    await waitFor(() =>
      expect(onSessionEnded).toHaveBeenCalledWith("Sua sessão terminou. Entre de novo para continuar."),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("reabrir a janela começa do passo 1, com o campo vazio", () => {
    renderizar();
    const janela = irAoPasso3();
    fireEvent.click(within(janela).getByRole("button", { name: "Não excluir" }));

    const nova = abrir();

    expect(within(nova).getByRole("img", { name: "Passo 1 de 3" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Para continuar, digite/)).toHaveValue("");
    expect(within(nova).getByRole("button", { name: "Continuar" })).toBeDisabled();
  });
});
