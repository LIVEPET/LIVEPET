import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import EditProfile from "./EditProfile";
import Profile from "./Profile";
import { authService, petsService } from "@/services/api";

vi.mock("@/services/api", () => ({
  authService: {
    getMe: vi.fn(),
    getCurrentUser: vi.fn(),
    updateMe: vi.fn(),
    verifyPassword: vi.fn(),
  },
  petsService: { list: vi.fn() },
}));

vi.mock("@/lib/image", () => ({
  compressImage: vi.fn(async () => "data:image/jpeg;base64,FOTO_NOVA"),
}));

vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

const TUTOR = {
  id: "user-123",
  nome: "Yasmim Souza",
  email: "yasmim@livepet.com",
  telefone: "(62) 99999-0000",
  cidade: "Goiânia",
  estado: "GO",
  nome_canil: "",
  bio: "Amante de animais",
  foto_url: "",
  criado_em: "2026-01-10T12:00:00Z",
};

const renderApp = (initialEntry = "/perfil/editar") =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/perfil" element={<Profile />}>
          <Route path="editar" element={<EditProfile />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  authService.getMe.mockResolvedValue(TUTOR);
  authService.getCurrentUser.mockReturnValue(TUTOR);
  petsService.list.mockResolvedValue([]);
});

describe("<EditProfile /> — janela \"Seus dados\" sobre o perfil", () => {
  it("abre em janela só com os dados usados para falar com o tutor", async () => {
    renderApp("/perfil/editar");

    expect(await screen.findByRole("dialog", { name: "Seus dados" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Nome")).toHaveValue("Yasmim Souza"));
    expect(screen.getByLabelText("Telefone / WhatsApp")).toHaveValue("(62) 99999-0000");
    expect(screen.getByLabelText("Cidade")).toHaveValue("Goiânia");
    expect(screen.getByLabelText("Estado")).toHaveValue("GO");
    expect(screen.queryByLabelText(/E-mail/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Bio/i)).not.toBeInTheDocument();
  });

  it("permite alterar dados e salva com sucesso chamando authService.updateMe e voltando para o perfil", async () => {
    const user = userEvent.setup();
    const salvo = { ...TUTOR, nome: "Yasmim Lima", cidade: "Palmas", estado: "TO" };
    authService.updateMe.mockImplementation(async () => {
      authService.getMe.mockResolvedValue(salvo);
      return salvo;
    });

    renderApp("/perfil/editar");

    const campoNome = await screen.findByLabelText("Nome");
    await user.clear(campoNome);
    await user.type(campoNome, "Yasmim Lima");

    const campoCidade = screen.getByLabelText("Cidade");
    await user.clear(campoCidade);
    await user.type(campoCidade, "Palmas");

    const campoEstado = screen.getByLabelText("Estado");
    await user.selectOptions(campoEstado, "TO");

    await user.click(screen.getByRole("button", { name: "Salvar" }));

    expect(authService.updateMe).toHaveBeenCalledTimes(1);
    expect(authService.updateMe).toHaveBeenCalledWith(
      expect.objectContaining({
        nome: "Yasmim Lima",
        cidade: "Palmas",
        estado: "TO",
      }),
    );
    expect(toast.success).toHaveBeenCalledWith("Perfil salvo com sucesso!", expect.anything());
    expect(await screen.findByText("Yasmim Lima")).toBeInTheDocument();
  });

  it("fechar a janela volta para o perfil sem salvar", async () => {
    const user = userEvent.setup();
    renderApp("/perfil/editar");

    const campoNome = await screen.findByLabelText("Nome");
    await user.clear(campoNome);
    await user.type(campoNome, "Nome Cancelado");

    await user.click(screen.getByRole("button", { name: "Fechar" }));

    expect(authService.updateMe).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(await screen.findByText("Yasmim Souza")).toBeInTheDocument();
  });

  it("foca automaticamente no campo telefone quando navegado com parâmetro de campo", async () => {
    renderApp("/perfil/editar?campo=telefone");

    const campoTel = await screen.findByLabelText("Telefone / WhatsApp");
    await waitFor(() => expect(campoTel).toHaveFocus());
  });
});
