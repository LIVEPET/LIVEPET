import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PetRegister from "./PetRegister";
import { authService, petsService } from "@/services/api";

vi.mock("@/services/api", () => ({
  authService: {
    isAuthenticated: vi.fn(),
    getCurrentUser: vi.fn(),
    getMe: vi.fn(),
    updateMe: vi.fn(),
    onAuthStateChange: vi.fn(),
  },
  petsService: { get: vi.fn(), create: vi.fn(), update: vi.fn(), getSpecies: vi.fn() },
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), warning: vi.fn() }),
}));

const reload = vi.fn();
const renderAt = (entry) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/pets" element={<><h1>Meus pets</h1><Outlet context={{ reload }} /></>}>
          <Route path="novo" element={<PetRegister />} />
          <Route path=":id/editar" element={<PetRegister />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

const asTutor = (user) => {
  authService.getCurrentUser.mockReturnValue(user);
  authService.getMe.mockResolvedValue(user);
};

const goToStep2 = async (user, name = "Thor") => {
  await user.type(screen.getByLabelText("Como ele se chama?"), name);
  await user.click(screen.getByRole("button", { name: "Continuar" }));
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  authService.isAuthenticated.mockReturnValue(true);
  authService.updateMe.mockResolvedValue({});
  petsService.getSpecies.mockResolvedValue([]);
  petsService.create.mockResolvedValue({ id: 7 });
  petsService.update.mockResolvedValue({ id: 7 });
});

describe("Cadastro de pet em janela", () => {
  it("cadastra em 2 passos, sem porte nem peso, e pede o telefone só a quem não tem", async () => {
    asTutor({ id: 1 });
    const user = userEvent.setup();
    renderAt("/pets/novo");

    await user.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByText("Informe o nome do pet")).toBeInTheDocument();

    await goToStep2(user);
    expect(screen.queryByText(/porte/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/peso/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cadastrar Thor" }));
    expect(screen.getByText("Selecione o sexo")).toBeInTheDocument();
    expect(screen.getByText("Informe o telefone do tutor")).toBeInTheDocument();
    expect(petsService.create).not.toHaveBeenCalled();

    await user.click(screen.getByRole("radio", { name: "Macho" }));
    await user.type(screen.getByLabelText("Seu telefone, caso Thor se perca"), "62988880000");
    await user.click(screen.getByRole("button", { name: "Cadastrar Thor" }));

    expect(await screen.findByRole("dialog", { name: "O Thor chegou!" })).toBeInTheDocument();
    const payload = petsService.create.mock.calls[0][0];
    expect(payload).toEqual({
      nome: "Thor",
      especie: "Cachorro",
      raca: null,
      cor: null,
      sexo: "Macho",
      data_nascimento: null,
      microchip: null,
      foto_url: null,
    });
    expect(authService.updateMe).toHaveBeenCalledWith({ telefone: "(62) 98888-0000" });
    expect(reload).toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Ver o Cartão Animal" })).toHaveAttribute("href", "/cartao?id=7");
  });

  it("não pede telefone a quem já tem no perfil e fecha voltando para o pet", async () => {
    asTutor({ id: 1, telefone: "(62) 98888-0000" });
    const user = userEvent.setup();
    renderAt("/pets/novo");

    await goToStep2(user, "Mia");
    expect(screen.queryByLabelText(/Seu telefone/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Fêmea" }));
    await user.click(screen.getByRole("button", { name: "Cadastrar Mia" }));
    expect(await screen.findByRole("dialog", { name: "A Mia chegou!" })).toBeInTheDocument();
    expect(authService.updateMe).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Meus pets" })).toBeInTheDocument();
  });

  it("na edição não envia porte, peso nem a foto que não mudou", async () => {
    asTutor({ id: 1, telefone: "(62) 98888-0000" });
    petsService.get.mockResolvedValue({
      id: 7,
      nome: "Thor",
      especie: "Cachorro",
      raca: "Golden",
      cor: "Caramelo",
      sexo: "Macho",
      porte: "Grande",
      peso: 30,
      microchip: "985000000000001",
      foto_url: "data:image/png;base64,AAAA",
    });
    const user = userEvent.setup();
    renderAt("/pets/7/editar");

    expect(await screen.findByLabelText("Microchip")).toHaveValue("985000000000001");
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    const [id, payload] = petsService.update.mock.calls[0];
    expect(id).toBe("7");
    expect(payload).toMatchObject({ nome: "Thor", cor: "Caramelo", microchip: "985000000000001" });
    expect(payload).not.toHaveProperty("porte");
    expect(payload).not.toHaveProperty("peso");
    expect(payload).not.toHaveProperty("foto_url");
  });
});
