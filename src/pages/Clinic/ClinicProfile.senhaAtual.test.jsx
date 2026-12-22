import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { clinicService } from "@/services/api";
import { ClinicProvider } from "@/contexts/ClinicContext";
import ClinicProfile from "./ClinicProfile";

// Perfil da clínica: trocar o e-mail de acesso pede a senha atual.

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

vi.mock("@/services/api", () => ({
  getClinicAuthToken: () => "token-clinica",
  clinicService: {
    isAuthenticated: vi.fn(() => true),
    getCurrentClinic: vi.fn(() => ({ id: 7, nome: "Clínica Vet Vida" })),
    getProfile: vi.fn(),
    listAppointments: vi.fn(),
    listPatients: vi.fn(),
    listVeterinarians: vi.fn(),
    updateProfile: vi.fn(),
    logout: vi.fn(),
  },
}));

const perfilServidor = { id: 7, nome: "Clínica Vet Vida", crmv: "SP-1", telefone: "(11) 4000-0000", email: "vida@vet.com" };

const montar = async () => {
  render(
    <ClinicProvider>
      <MemoryRouter>
        <ClinicProfile />
      </MemoryRouter>
    </ClinicProvider>,
  );
  await waitFor(() => expect(screen.getByLabelText("E-mail").value).toBe("vida@vet.com"));
};

const trocarEmail = async (novo) => {
  const campo = screen.getByLabelText("E-mail");
  await userEvent.clear(campo);
  await userEvent.type(campo, novo);
};

const salvar = () => userEvent.click(screen.getByRole("button", { name: /Salvar alterações/ }));

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  clinicService.isAuthenticated.mockReturnValue(true);
  clinicService.getProfile.mockResolvedValue({ ...perfilServidor });
  clinicService.listAppointments.mockResolvedValue([]);
  clinicService.listPatients.mockResolvedValue([]);
  clinicService.listVeterinarians.mockResolvedValue([]);
});

describe("Perfil da clínica: senha atual para trocar o e-mail", () => {
  it("só mostra o campo de senha atual quando o e-mail muda", async () => {
    await montar();
    expect(screen.queryByLabelText("Senha atual")).toBeNull();

    await trocarEmail("novo@vet.com");
    const senha = screen.getByLabelText("Senha atual");
    expect(senha.type).toBe("password");
    expect(senha.required).toBe(true);
    expect(senha.getAttribute("autocomplete")).toBe("current-password");

    await trocarEmail("VIDA@vet.com");
    expect(screen.queryByLabelText("Senha atual")).toBeNull();
  });

  it("salvar sem trocar o e-mail não pede nem envia senha", async () => {
    clinicService.updateProfile.mockResolvedValue({ ...perfilServidor, nome: "Vet Vida 24h" });
    await montar();
    const nome = screen.getByLabelText("Nome");
    await userEvent.clear(nome);
    await userEvent.type(nome, "Vet Vida 24h");
    await salvar();

    await waitFor(() => expect(clinicService.updateProfile).toHaveBeenCalledTimes(1));
    const enviado = clinicService.updateProfile.mock.calls[0][0];
    expect(enviado.nome).toBe("Vet Vida 24h");
    expect(enviado).not.toHaveProperty("senha_atual");
    expect(toast.success).toHaveBeenCalledWith("Perfil da clínica atualizado!");
    expect(clinicService.logout).not.toHaveBeenCalled();
  });

  it("envia a senha atual junto com o novo e-mail, limpa o campo e pede novo login", async () => {
    clinicService.updateProfile.mockResolvedValue({ ...perfilServidor, email: "novo@vet.com" });
    await montar();
    await trocarEmail("novo@vet.com");
    await userEvent.type(screen.getByLabelText("Senha atual"), "SenhaAtual123");
    await salvar();

    await waitFor(() => expect(clinicService.updateProfile).toHaveBeenCalledTimes(1));
    const enviado = clinicService.updateProfile.mock.calls[0][0];
    expect(enviado.email).toBe("novo@vet.com");
    expect(enviado.senha_atual).toBe("SenhaAtual123");
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "E-mail de acesso alterado",
        expect.objectContaining({
          description: "Por segurança, a sessão foi encerrada. Entre de novo com o novo e-mail.",
        }),
      ),
    );
    // A sessão antiga deixou de valer no servidor: a tela sai para o login.
    expect(clinicService.logout).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText("Senha atual")).toBeNull();
  });

  it("se o servidor recusar a senha, avisa e volta ao e-mail salvo", async () => {
    clinicService.updateProfile.mockRejectedValue(new Error("Senha atual incorreta."));
    await montar();
    await trocarEmail("novo@vet.com");
    await userEvent.type(screen.getByLabelText("Senha atual"), "errada123456");
    await salvar();

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Não foi possível salvar o perfil da clínica.",
        expect.objectContaining({ description: "Senha atual incorreta." }),
      ),
    );
    await waitFor(() => expect(screen.getByLabelText("E-mail").value).toBe("vida@vet.com"));
    expect(toast.success).not.toHaveBeenCalled();
    expect(clinicService.logout).not.toHaveBeenCalled();
  });

  it("o botão do olho mostra e esconde a senha atual, sem enviar o formulário", async () => {
    await montar();
    await trocarEmail("novo@vet.com");
    const senha = screen.getByLabelText("Senha atual");
    await userEvent.type(senha, "SenhaAtual123");

    const olho = screen.getByRole("button", { name: "Mostrar senha" });
    expect(olho.getAttribute("aria-controls")).toBe(senha.id);
    await userEvent.click(olho);
    expect(senha.type).toBe("text");
    expect(senha.value).toBe("SenhaAtual123");
    expect(screen.getByText("Senha visível.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Esconder senha" }));
    expect(senha.type).toBe("password");
    expect(clinicService.updateProfile).not.toHaveBeenCalled();
  });

  it("a ajuda do campo continua ligada a ele para o leitor de tela", async () => {
    await montar();
    await trocarEmail("novo@vet.com");
    const senha = screen.getByLabelText("Senha atual");
    const ajuda = document.getElementById(senha.getAttribute("aria-describedby"));
    expect(ajuda).toHaveTextContent("Para trocar o e-mail de acesso, confirme com a senha atual da clínica.");
    expect(ajuda).toHaveTextContent("Depois da troca, você entra de novo com o novo e-mail.");
  });
});
