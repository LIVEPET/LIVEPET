import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { authService, petsService, setStoredAuth, statsService } from "@/services/api";
import { vaccineAlerts } from "@/components/home/memberSummary";
import Index from "./Index";

vi.mock("@/services/api", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    petsService: { list: vi.fn() },
    statsService: { get: vi.fn() },
  };
});

const usuario = { id: 7, nome: "Ana Souza", telefone: "" };

const renderIndex = (rota = "/") =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      <Index />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  setStoredAuth("token-de-teste", usuario);
  petsService.list.mockResolvedValue([]);
  statsService.get.mockResolvedValue({ tutores: 2, pets: 3 });
  // A seção de números do visitante usa esta função do navegador.
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => act(() => authService.logout()));

describe("<Index /> de quem já entrou na conta", () => {
  it("dá boas-vindas e tira o que é só para visitante", async () => {
    renderIndex();

    expect(screen.getByRole("heading", { name: "Seja bem-vindo, Ana!" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: /Cadastrar meu primeiro pet/ })).toHaveAttribute("href", "/pets/novo");
    expect(screen.getByText("Por onde começar")).toBeInTheDocument();
    expect(screen.queryByText(/Criar conta/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Dúvidas/)).not.toBeInTheDocument();
    expect(screen.queryByText(/sem conta/)).not.toBeInTheDocument();
    expect(statsService.get).not.toHaveBeenCalled();
  });

  it("começa zerado e lembra do telefone", async () => {
    renderIndex();

    await screen.findByText("Por onde começar");
    expect(screen.getAllByText("0")).toHaveLength(3);
    expect(screen.getByRole("link", { name: /Coloque seu telefone/ })).toHaveAttribute("href", "/perfil/editar");
  });

  it("mostra os pets e a vacina atrasada", async () => {
    petsService.list.mockResolvedValue([
      {
        id: 3,
        nome: "Mia",
        vaccines: [{ nome: "Antirrábica", data_aplicacao: "2020-01-01", proxima_dose: "2021-01-01" }],
      },
    ]);

    renderIndex();

    expect(await screen.findByRole("link", { name: /Mia: Antirrábica/ })).toHaveAttribute("href", "/saude?petId=3");
    expect(screen.getByRole("link", { name: "Ver meus pets" })).toHaveAttribute("href", "/pets");
  });

  it("não mostra zero quando a busca falha e deixa tentar de novo", async () => {
    petsService.list.mockRejectedValueOnce(new Error("sem rede"));

    renderIndex();

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText("0")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Por onde começar")).toBeInTheDocument();
  });

  it("guarda as dúvidas para quem pede a Central de Ajuda", () => {
    renderIndex("/#faq");

    expect(screen.getByRole("heading", { name: /Dúvidas/ })).toBeInTheDocument();
  });

  it("volta ao Início de visitante ao sair da conta", async () => {
    renderIndex();
    await screen.findByText("Por onde começar");

    act(() => authService.logout());

    expect(screen.getAllByRole("link", { name: /Criar conta grátis/ }).length).toBeGreaterThan(0);
  });
});

describe("vaccineAlerts", () => {
  it("ignora a dose que já teve reforço e a que está longe de vencer", () => {
    const pets = [
      {
        id: 1,
        nome: "Thor",
        vaccines: [
          { nome: "V10", data_aplicacao: "2024-01-01", proxima_dose: "2025-01-01" },
          { nome: "v10 ", data_aplicacao: "2025-01-05", proxima_dose: "2026-01-05" },
        ],
      },
    ];

    expect(vaccineAlerts(pets, new Date(2025, 5, 1))).toEqual([]);
    expect(vaccineAlerts(pets, new Date(2025, 11, 30))).toMatchObject([{ petNome: "Thor", dias: 6 }]);
  });
});
