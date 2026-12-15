import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PetCard from "./PetCard";
import { getStoredUser, petsService } from "@/services/api";

vi.mock("@/services/api", () => ({
  getStoredUser: vi.fn(),
  petsService: {
    list: vi.fn(),
    getPublicEmergency: vi.fn(),
    addCareContact: vi.fn(),
    deleteCareContact: vi.fn(),
  },
}));

const abrir = (rota) =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      <PetCard />
    </MemoryRouter>,
  );

const publico = {
  nome: "Thor",
  especie: "Cachorro",
  raca: "Golden Retriever",
  cor: "Caramelo",
  peso: 31,
  microchip: "981000000000001",
  token_publico: "abc",
  tutor_nome: "Mariana Costa",
  tutor_telefone: "(62) 99999-1234",
  vacinas_principais: [{ nome: "V10", data_aplicacao: "2026-03-10" }],
  avisos_medicos: "Alergia: dipirona",
  contatos_emergencia: [{ id: 1, nome: "Pedro Vizinho", telefone: "62988887777", funcao: "Apoio" }],
};

const pet = {
  id: 1,
  nome: "Thor",
  especie: "Cachorro",
  raca: "Golden Retriever",
  token_publico: "abc",
  vaccines: [],
  care_contacts: [],
};

describe("Cartão Animal: quem lê o QR Code", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    petsService.getPublicEmergency.mockResolvedValue(publico);
  });

  it("mostra o básico do animal e um jeito de chamar o tutor", async () => {
    abrir("/cartao?token=abc");
    expect(await screen.findByRole("heading", { name: "Thor" })).toBeInTheDocument();
    expect(screen.getByText("Cachorro")).toBeInTheDocument();
    expect(screen.getByText("V10")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Ligar para o tutor/ })).toHaveAttribute("href", "tel:62999991234");
    expect(screen.getByRole("link", { name: /WhatsApp/ }).getAttribute("href")).toContain("wa.me/5562999991234");
  });

  it("não escreve dados pessoais nem prontuário na página", async () => {
    const { container } = abrir("/cartao?token=abc");
    await screen.findByRole("heading", { name: "Thor" });
    const texto = container.textContent;
    for (const escondido of ["Mariana", "99999", "981000000000001", "dipirona", "Pedro", "Golden", "Caramelo", "31"]) {
      expect(texto).not.toContain(escondido);
    }
  });
});

describe("Cartão Animal: tela do tutor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getStoredUser.mockReturnValue({ nome: "Mariana Costa", telefone: "62999991234" });
    petsService.list.mockResolvedValue([pet]);
  });

  it("não tem a barra de cima nem valores que ninguém informou", async () => {
    abrir("/cartao?id=1");
    await screen.findByRole("heading", { name: "Cartão Animal" });
    expect(screen.queryByRole("navigation", { name: "Seções de pets" })).not.toBeInTheDocument();
    for (const inventado of ["Médio", "Padrão", "Porte", "Frequência"]) {
      expect(screen.queryByText(inventado)).not.toBeInTheDocument();
    }
  });

  it("deixa imprimir, copiar e ampliar o QR com um toque", async () => {
    const user = userEvent.setup();
    abrir("/cartao?id=1");
    expect(await screen.findByRole("button", { name: /Imprimir/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Copiar link/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Ampliar QR Code/ }));
    expect(await screen.findByRole("dialog", { name: "QR Code de Thor" })).toBeInTheDocument();
  });

  it("o cartão impresso não leva dados do tutor", async () => {
    abrir("/cartao?id=1");
    const impresso = await screen.findByTestId("cartao-impresso");
    expect(impresso).toHaveTextContent("Thor");
    expect(impresso.textContent).not.toMatch(/Mariana|99999/);
  });

  it("avisa quando falta o telefone", async () => {
    getStoredUser.mockReturnValue({ nome: "Mariana Costa", telefone: "" });
    abrir("/cartao?id=1");
    expect(await screen.findByRole("link", { name: "Adicionar telefone" })).toHaveAttribute("href", "/perfil/editar");
  });

  it("salva contato de apoio como privado", async () => {
    const user = userEvent.setup();
    petsService.addCareContact.mockResolvedValue({ id: 9, nome: "Pedro", funcao: "Contato de apoio", telefone: "(62) 98888-7777" });
    abrir("/cartao?id=1");
    await user.click(await screen.findByRole("button", { name: /Contatos de apoio/ }));
    await user.click(screen.getByRole("button", { name: /Adicionar contato/ }));
    await user.type(screen.getByLabelText("Nome"), "Pedro");
    await user.type(screen.getByLabelText("Telefone"), "62988887777");
    await user.click(screen.getByRole("button", { name: "Adicionar" }));
    expect(petsService.addCareContact).toHaveBeenCalledWith(1, expect.objectContaining({ categoria: "care" }));
    const secao = screen.getByRole("button", { name: /Contatos de apoio \(1\)/ }).closest("section");
    expect(within(secao).getByText("Pedro")).toBeInTheDocument();
  });
});
