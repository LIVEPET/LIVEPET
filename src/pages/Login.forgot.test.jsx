import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Login from "./Login";
import { authService } from "@/services/api";

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() },
  Toaster: () => null,
}));

const renderizar = (url = "/login") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/perfil" element={<p>meu perfil</p>} />
      </Routes>
    </MemoryRouter>,
  );

const digitar = (rotulo, valor) =>
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
const clicar = (nome) => fireEvent.click(screen.getByRole("button", { name: nome }));

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("Esqueci minha senha", () => {
  const irAteOCodigo = async () => {
    renderizar();
    digitar("E-mail", "ana@livepet.com");
    clicar("Esqueci minha senha");
    clicar("Enviar código");
    await screen.findByRole("heading", { name: "Crie sua nova senha" });
  };

  it("envia o código, cria a nova senha e entra na conta", async () => {
    const pedir = vi.spyOn(authService, "requestPasswordReset").mockResolvedValue({});
    const salvar = vi.spyOn(authService, "resetPassword").mockResolvedValue({});
    const entrar = vi.spyOn(authService, "login").mockResolvedValue({});

    await irAteOCodigo();
    expect(pedir).toHaveBeenCalledWith({ email: "ana@livepet.com" });

    digitar("Código recebido por e-mail", "12ab3456");
    digitar("Nova senha", "nova4567");
    digitar("Repita a nova senha", "nova4567");
    clicar("Salvar nova senha");

    await screen.findByText("meu perfil");
    expect(salvar).toHaveBeenCalledWith({
      email: "ana@livepet.com",
      codigo: "123456",
      senha: "nova4567",
    });
    expect(entrar).toHaveBeenCalledWith({ email: "ana@livepet.com", senha: "nova4567" });
  });

  it("não envia se as duas senhas forem diferentes", async () => {
    vi.spyOn(authService, "requestPasswordReset").mockResolvedValue({});
    const salvar = vi.spyOn(authService, "resetPassword");

    await irAteOCodigo();
    digitar("Código recebido por e-mail", "123456");
    digitar("Nova senha", "nova4567");
    digitar("Repita a nova senha", "nova4568");
    clicar("Salvar nova senha");

    expect(screen.getByText("As duas senhas precisam ser iguais.")).toBeInTheDocument();
    expect(salvar).not.toHaveBeenCalled();
  });

  it("mostra o erro quando o código está errado", async () => {
    vi.spyOn(authService, "requestPasswordReset").mockResolvedValue({});
    vi.spyOn(authService, "resetPassword").mockRejectedValue(new Error("Código incorreto ou vencido."));

    await irAteOCodigo();
    digitar("Código recebido por e-mail", "000000");
    digitar("Nova senha", "nova4567");
    digitar("Repita a nova senha", "nova4567");
    clicar("Salvar nova senha");

    expect(await screen.findByText("Código incorreto ou vencido.")).toBeInTheDocument();
  });

  it("oferece criar nova senha quando o e-mail já tem cadastro", async () => {
    vi.spyOn(authService, "register").mockRejectedValue(
      new Error("Já existe um usuário cadastrado com este e-mail."),
    );
    renderizar("/login?tab=signup");
    digitar("Nome completo", "Ana Lima");
    digitar("E-mail", "ana@livepet.com");
    digitar("Senha", "senha123");
    fireEvent.click(screen.getByRole("checkbox"));
    clicar("Criar conta grátis");

    fireEvent.click(await screen.findByRole("button", { name: "Criar uma nova senha" }));
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Esqueceu a senha?" })).toBeInTheDocument(),
    );
    expect(screen.getByLabelText("E-mail")).toHaveValue("ana@livepet.com");
  });
});
