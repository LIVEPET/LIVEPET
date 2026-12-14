import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Pets from "./Pets";
import { getStoredUser, petsService } from "@/services/api";

vi.mock("@/services/api", () => ({
  getStoredUser: vi.fn(() => ({ id: 7 })),
  petsService: {
    list: vi.fn(),
    listClinicLinkRequests: vi.fn(),
    respondClinicLinkRequest: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), loading: vi.fn(), dismiss: vi.fn() }),
}));

// Dia do calendário local, como o que o tutor digita.
const dia = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE");

const THOR = {
  id: 1,
  nome: "Thor",
  especie: "Cachorro",
  raca: "Golden Retriever",
  lineage: { status_verificacao: "declaratorio" },
  medical_records: [{ descricao: "Consulta", data_registro: "2026-01-10" }],
  vaccines: [{ nome: "V10", data_aplicacao: dia(-60), proxima_dose: dia(300) }],
};
const MIA = {
  id: 2,
  nome: "Mia",
  especie: "Gato",
  raca: "Siamês",
  vaccines: [{ nome: "Antirrábica", data_aplicacao: dia(-400), proxima_dose: dia(-20) }],
};

const Endereco = () => <output data-testid="endereco">{useLocation().pathname + useLocation().search}</output>;

const renderizar = async (rota = "/pets", pets = [THOR, MIA]) => {
  petsService.list.mockResolvedValue(pets);
  render(
    <MemoryRouter initialEntries={[rota]}>
      <Pets />
      <Endereco />
    </MemoryRouter>,
  );
  await waitFor(() => expect(screen.queryByText(/Carregando seus pets/)).not.toBeInTheDocument());
};

const destinos = (nome) => within(screen.getByRole("navigation", { name: `Destinos de ${nome}` }));

describe("Pets", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    petsService.listClinicLinkRequests.mockResolvedValue([]);
    getStoredUser.mockReturnValue({ id: 7 });
  });

  it("mostra um pet por vez, com os destinos dele", async () => {
    await renderizar();

    expect(screen.getByRole("heading", { level: 2, name: "Thor" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 2, name: "Mia" })).not.toBeInTheDocument();
    const nav = destinos("Thor");
    expect(nav.getByRole("link", { name: /Saúde/ })).toHaveAttribute("href", "/saude?petId=1");
    expect(nav.getByRole("link", { name: /Histórico 1 consulta/ })).toHaveAttribute("href", "/historico-medico?petId=1");
    expect(nav.getByRole("link", { name: /Cartão digital/ })).toHaveAttribute("href", "/cartao?id=1");
    expect(nav.getByRole("link", { name: /Pedigree Declarado pelo tutor/ })).toHaveAttribute("href", "/pedigree?petId=1");
    expect(nav.getByRole("link", { name: /Tarefas/ })).toHaveAttribute("href", "/tasks");
    expect(nav.queryByText("Vacinas")).not.toBeInTheDocument();
    expect(screen.queryByText(/Lembrete:/)).not.toBeInTheDocument();
  });

  it("um toque no outro pet troca o quadro e mostra o lembrete, sem nada para preencher", async () => {
    const user = userEvent.setup();
    await renderizar();

    await user.click(screen.getByRole("button", { name: /^Mia/ }));

    expect(screen.getByRole("button", { name: /^Mia/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("link", { name: /Lembrete: Antirrábica atrasada há 20 dias/ })).toHaveAttribute("href", "/saude?petId=2");
    expect(screen.queryByText("Marcar como aplicada")).not.toBeInTheDocument();
  });

  it("o aviso de todos os pets leva à Saúde, só para consulta", async () => {
    const user = userEvent.setup();
    await renderizar();

    await user.click(screen.getByRole("button", { name: /Ver avisos de vacina/ }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: /Mia/ }));

    expect(screen.getByTestId("endereco")).toHaveTextContent("/saude?petId=2");
  });

  it("volta no pet que está no endereço", async () => {
    await renderizar("/pets?pet=2");
    expect(screen.getByRole("heading", { level: 2, name: "Mia" })).toBeInTheDocument();
  });

  it("pet sem vacina não convida o tutor a anotar", async () => {
    await renderizar("/pets", [{ id: 3, nome: "Bento", especie: "Cachorro" }]);
    expect(destinos("Bento").queryByText(/Vacina/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /vacina/i })).not.toBeInTheDocument();
  });

  it("favorito vai para o começo da fila e continua escolhido", async () => {
    const user = userEvent.setup();
    await renderizar("/pets?pet=2");

    await user.click(screen.getByRole("button", { name: "Favoritar Mia" }));

    const fila = within(screen.getByRole("group", { name: "Escolha o pet" })).getAllByRole("button");
    expect(fila[0]).toHaveTextContent("Mia");
    expect(screen.getByRole("heading", { level: 2, name: "Mia" })).toBeInTheDocument();
  });

  it("editar, trocar foto e excluir ficam no menu ⋯", async () => {
    const user = userEvent.setup();
    petsService.delete.mockResolvedValue({});
    await renderizar();

    await user.click(screen.getByRole("button", { name: "Mais ações de Thor" }));
    expect(screen.getByRole("menuitem", { name: /Editar dados/ })).toHaveAttribute("href", "/pets/novo?id=1");
    expect(screen.getByRole("menuitem", { name: /Trocar foto/ })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /vacina/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole("menuitem", { name: /Excluir pet/ }));
    fireEvent.click(screen.getByRole("button", { name: "Excluir pet" }));

    await waitFor(() => expect(petsService.delete).toHaveBeenCalledWith(1));
    expect(await screen.findByRole("heading", { level: 2, name: "Mia" })).toBeInTheDocument();
  });

  it("a busca só aparece quando há muitos pets", async () => {
    const user = userEvent.setup();
    const muitos = Array.from({ length: 9 }, (_, i) => ({ id: i + 1, nome: `Pet ${i + 1}`, especie: "Cachorro" }));
    await renderizar("/pets", muitos);

    await user.type(screen.getByRole("textbox", { name: /Buscar pet/ }), "pet 7");

    expect(screen.getByRole("heading", { level: 2, name: "Pet 7" })).toBeInTheDocument();
  });

  it("sem pets, convida a cadastrar e mantém os outros caminhos", async () => {
    await renderizar("/pets", []);
    expect(screen.getByRole("link", { name: /Cadastrar Meu Primeiro Pet/ })).toHaveAttribute("href", "/pets/novo");
    const outras = within(screen.getByRole("navigation", { name: "Outras áreas" }));
    expect(outras.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/pedigree", "/tasks", "/cartao"]);
  });
});
