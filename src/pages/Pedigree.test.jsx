import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import Pedigree from "./Pedigree";
import { lineageService, petsService } from "@/services/api";

vi.mock("@/services/api", () => ({
  petsService: { list: vi.fn(), update: vi.fn() },
  lineageService: {
    getReceivedRequests: vi.fn(),
    getSentRequests: vi.fn(),
    approveRequest: vi.fn(),
    rejectRequest: vi.fn(),
    createRequest: vi.fn(),
    searchByToken: vi.fn(),
    updateLineage: vi.fn(),
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// Dados de exemplo.
const PETS = [
  {
    id: 7,
    nome: "Thor",
    especie: "Cachorro",
    raca: "Golden Retriever",
    token_publico: "ab12cd34ef567890",
    data_nascimento: "2023-05-10",
    lineage: { pai_nome: "Zeus", pai_registro: "CBKC-1234ABCD", pai_pet_id: 30, avo_pat_m_nome: "Apolo" },
  },
  { id: 8, nome: "Mia", especie: "Gato" },
];

const renderizar = (entrada = "/pedigree") =>
  render(
    <MemoryRouter initialEntries={[entrada]}>
      <Pedigree />
    </MemoryRouter>,
  );

const abrir = async (aba) => userEvent.click(await screen.findByRole("tab", { name: new RegExp(aba) }));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

beforeEach(() => {
  vi.clearAllMocks();
  petsService.list.mockResolvedValue(PETS);
  lineageService.getReceivedRequests.mockResolvedValue([]);
  lineageService.getSentRequests.mockResolvedValue([]);
  lineageService.updateLineage.mockResolvedValue({});
});

describe("Pedigree", () => {
  it("mostra a árvore com código LivePet e sem barra de categorias", async () => {
    renderizar();
    expect(await screen.findByText("Zeus")).toBeInTheDocument();
    expect(screen.getByText("LP-1234ABCD")).toBeInTheDocument();
    expect(screen.getByText("LP-AB12CD34")).toBeInTheDocument();
    expect(screen.getByText("Aprovado")).toBeInTheDocument();
    expect(screen.queryByText(/CBKC-/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Histórico|Tarefas|Saúde/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Não é pedigree oficial/)).toBeInTheDocument();
  });

  it("leva ao cadastro pelo espaço vazio e salva sem alterar o vínculo aprovado", async () => {
    renderizar();
    await userEvent.click(await screen.findByRole("button", { name: /Adicionar Mãe/ }));
    await userEvent.type(screen.getByLabelText("Nome da mãe"), "Luna");
    await userEvent.click(screen.getByRole("button", { name: "Salvar família" }));
    expect(lineageService.updateLineage).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ pai_nome: "Zeus", pai_registro: "CBKC-1234ABCD", mae_nome: "Luna", avo_pat_m_nome: "Apolo" }),
    );
    expect(petsService.update).not.toHaveBeenCalled();
  });

  it("pede autorização pelo código, sem mostrar dados do outro tutor", async () => {
    lineageService.searchByToken.mockResolvedValue({ id: 40, nome: "Luna", raca: "Golden", tutor_nome: "Pessoa Exemplo", tutor_cidade: "Cidade Exemplo" });
    lineageService.createRequest.mockResolvedValue({});
    renderizar();
    await abrir("Cadastrar");
    const mae = screen.getByRole("group", { name: "Mãe" });
    await userEvent.click(within(mae).getByRole("button", { name: "Tenho o código" }));
    await userEvent.type(within(mae).getByLabelText(/Código LivePet/), "lp-99aa88bb");
    await userEvent.click(within(mae).getByRole("button", { name: "Buscar" }));
    expect(lineageService.searchByToken).toHaveBeenCalledWith("99aa88bb");
    expect(await within(mae).findByText("Luna")).toBeInTheDocument();
    expect(screen.queryByText(/Pessoa Exemplo|Cidade Exemplo/)).not.toBeInTheDocument();
    await userEvent.click(within(mae).getByRole("button", { name: /Pedir autorização/ }));
    expect(lineageService.createRequest).toHaveBeenCalledWith(
      expect.objectContaining({ filhote_pet_id: 7, ascendente_pet_id: 40, tipo_vinculo: "mae" }),
    );
  });

  it("avisa e responde um pedido recebido", async () => {
    lineageService.getReceivedRequests.mockResolvedValue([
      { id: 5, status: "pendente", tipo_vinculo: "pai", filhote_nome: "Bidu", ascendente_nome: "Thor", solicitante_nome: "Nome Exemplo" },
    ]);
    lineageService.approveRequest.mockResolvedValue({});
    renderizar();
    expect(await screen.findByText("Thor como pai de Bidu")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Aprovar" }));
    expect(lineageService.approveRequest).toHaveBeenCalledWith(5);
  });

  it("explica o documento oficial com sites, conforme a espécie", async () => {
    renderizar("/pedigree?petId=8");
    await abrir("Oficial");
    expect(screen.getByRole("button", { name: "Gato" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("link", { name: /Clubes filiados/ })).toHaveAttribute("href", "https://www.fifebrasil.com.br/clubes-afiliados");
    await userEvent.click(screen.getByRole("button", { name: "Cachorro" }));
    expect(screen.getByRole("link", { name: /Achar um Kennel Club/ })).toHaveAttribute("href", "https://cbkc.org/clubes");
  });
});
