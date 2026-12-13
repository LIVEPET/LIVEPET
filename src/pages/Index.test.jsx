
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { statsService } from "@/services/api";
import Index from "./Index";

vi.mock("@/services/api", async (importOriginal) => {
  const actual = await importOriginal();

  return {
    ...actual,
    statsService: {
      get: vi.fn(),
    },
  };
});

// Isola os componentes que não fazem parte do escopo da Issue #200.
vi.mock("@/components/Features", () => ({ default: () => null }));
vi.mock("@/components/HowItWorks", () => ({ default: () => null }));
vi.mock("@/components/Testimonials", () => ({ default: () => null }));
vi.mock("@/components/FAQ", () => ({ default: () => null }));
vi.mock("@/components/CTABanner", () => ({ default: () => null }));

const dadosValidos = {
  tutores: 2,
  pets: 3,
  pedigrees: 1,
};

const renderIndex = () =>
  render(
    <MemoryRouter>
      <Index />
    </MemoryRouter>,
  );

const esperaSoRecursos = async () => {
  expect(await screen.findByText("QR Code")).toBeInTheDocument();
  expect(screen.queryByText("Pets cadastrados")).not.toBeInTheDocument();
  expect(screen.queryByText("—")).not.toBeInTheDocument();
};

beforeEach(() => {
  vi.clearAllMocks();

  statsService.get.mockResolvedValue(dadosValidos);

  // Simula a entrada da seção de estatísticas na área visível.
  class MockIntersectionObserver {
    constructor(callback) {
      this.callback = callback;
    }

    observe(target) {
      this.callback([{ isIntersecting: true, target }]);
    }

    disconnect() {}
    unobserve() {}
  }

  vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
  // Conclui a animação de contagem imediatamente nos testes.
vi.stubGlobal("requestAnimationFrame", (callback) => {
  queueMicrotask(() => callback(performance.now() + 1400));
  return 1;
});

vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

describe("<Index /> - Issue #200", () => {
  it("faz apenas uma chamada ao serviço de estatísticas", async () => {
    renderIndex();

    await waitFor(() => {
      expect(statsService.get).toHaveBeenCalledTimes(1);
    });
  });

  it("exibe os valores recebidos do serviço", async () => {
    renderIndex();

    await waitFor(
      () => {
        expect(screen.getByText("3")).toBeInTheDocument();
        expect(screen.getByText("2")).toBeInTheDocument();
        expect(screen.getByText("1")).toBeInTheDocument();
        expect(screen.getByText("Linhagem informada")).toBeInTheDocument();
        expect(screen.getByText(/não confere registros/)).toBeInTheDocument();
      },
      { timeout: 5000 },
    );
  });

  it("exibe Skeleton enquanto aguarda a resposta", () => {
    statsService.get.mockReturnValue(new Promise(() => {}));

    renderIndex();

    expect(screen.getAllByRole("status")).toHaveLength(4);
  });

  it("mostra só os recursos quando o serviço falha", async () => {
    statsService.get.mockRejectedValue(new Error("Falha de conexão"));

    renderIndex();

    await esperaSoRecursos();
  });

  it("rejeita respostas com campos inválidos", async () => {
    statsService.get.mockResolvedValue({
      tutores: -1,
      pets: 3,
      vacinas: 2,
      clinicas: 1,
    });

    renderIndex();

    await esperaSoRecursos();

    expect(statsService.get).toHaveBeenCalledTimes(1);
  });

  it("rejeita respostas com campos ausentes", async () => {
    statsService.get.mockResolvedValue({ tutores: 2 });

    renderIndex();

    await esperaSoRecursos();
  });

  it("mostra o recurso de pedigree quando não há número para exibir", async () => {
    statsService.get.mockResolvedValue({ tutores: 2, pets: 3 });

    renderIndex();

    expect(await screen.findByText("3 gerações")).toBeInTheDocument();
    expect(screen.queryByText(/informada|não confere/)).not.toBeInTheDocument();
  });
});
