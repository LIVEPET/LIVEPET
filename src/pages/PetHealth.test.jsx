import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import PetHealth from "./PetHealth";
import HistoryRedirect from "@/components/saude/HistoryRedirect";
import { vaccineSummary } from "@/components/pets/vaccineStatus";
import { calcularStatus, formatarData } from "@/lib/vacinas";
import { petsService } from "@/services/api";

vi.mock("@/services/api", () => ({
  petsService: { list: vi.fn(), listClinicLinkRequests: vi.fn(), respondClinicLinkRequest: vi.fn() },
}));

const HOJE = new Date(2026, 8, 22); // 22/09/2026

// Dados de exemplo.
const PETS = [
  {
    id: 7,
    nome: "Thor",
    especie: "Cachorro",
    raca: "Golden Retriever",
    peso: 31,
    vaccines: [
      { id: 1, nome: "V10", data_aplicacao: "2025-02-02", proxima_dose: "2026-02-02" },
      { id: 2, nome: "V10", data_aplicacao: "2026-03-14", proxima_dose: "2027-03-14", veterinario: "Clínica Veterinária" },
      { id: 3, nome: "Antirrábica", data_aplicacao: "2025-09-01", proxima_dose: "2026-09-01", lote: "A1", veterinario: "Dra. Ana Exemplo" },
    ],
    medical_records: [
      { id: 1, tipo: "Consulta - Clínica Exemplo", descricao: "Diagnóstico: otite\nPrescrição: gotas", peso_registrado: 31, data_registro: "2026-08-10T15:00:00" },
      { id: 2, tipo: "Alergia Identificada", descricao: "Alergia a frango", data_registro: "2026-01-05T15:00:00" },
    ],
  },
  { id: 8, nome: "Mia" },
];

const renderizar = (entrada = "/saude") =>
  render(
    <MemoryRouter initialEntries={[entrada]}>
      <Routes>
        <Route path="/saude" element={<PetHealth />} />
        <Route path="/historico-medico" element={<HistoryRedirect />} />
      </Routes>
    </MemoryRouter>,
  );

const situacao = async () => (await screen.findByRole("heading", { name: /Como .* está/ })).closest("section");

beforeAll(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(HOJE);
  Element.prototype.scrollIntoView = vi.fn();
});

afterAll(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  vi.clearAllMocks();
  petsService.list.mockResolvedValue(PETS);
  petsService.listClinicLinkRequests.mockResolvedValue([]);
  petsService.respondClinicLinkRequest.mockResolvedValue({});
});

describe("datas de vacina", () => {
  it("separa reforço atrasado, de hoje e futuro", () => {
    expect(calcularStatus("2026-02-02", HOJE).tipo).toBe("atrasada");
    expect(calcularStatus("2026-09-22", HOJE).tipo).toBe("em-dia");
    expect(formatarData("2026-03-14")).toBe("14/03/2026");
  });

  it("não cobra a dose antiga quando o reforço já foi feito", () => {
    const vacinas = [
      { name: "V10", lastDate: "2025-02-02", dueDate: "2026-02-02" },
      { name: "v10 ", lastDate: "2026-03-14", dueDate: "2027-03-14" },
    ];
    expect(vaccineSummary(vacinas).text).toBe("Em dia");
  });

  it("não chama de atrasada a vacina sem data de reforço", () => {
    const vacinas = [{ name: "V10", lastDate: "2025-02-02", dueDate: "2025-02-02" }];
    expect(vaccineSummary(vacinas).text).toBe("Sem reforço marcado");
  });
});

describe("<PetHealth />", () => {
  it("mostra a situação só com o que foi registrado", async () => {
    renderizar();
    const quadro = within(await situacao());

    expect(quadro.getByText("1 reforço atrasado")).toBeInTheDocument();
    expect(quadro.getByText(/Antirrábica: venceu há 21 dias/)).toBeInTheDocument();
    expect(quadro.getByText("Alergia a frango")).toBeInTheDocument();
    expect(quadro.getByText("10/08/2026")).toBeInTheDocument();
    expect(quadro.getByText("Clínica Exemplo")).toBeInTheDocument();
    expect(quadro.getByText(/31/)).toBeInTheDocument();
  });

  it("junta vacinas e atendimentos num histórico só, do mais novo ao mais antigo", async () => {
    renderizar();
    const historico = (await screen.findByRole("heading", { name: "Histórico médico" })).closest("section");

    expect(within(historico).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Consulta",
      "Vacina V10",
      "Alergia Identificada",
      "Vacina Antirrábica",
      "Vacina V10",
    ]);
    expect(within(historico).getByText("Diagnóstico: otite")).toBeInTheDocument();
    expect(within(historico).getByText("Dra. Ana Exemplo")).toBeInTheDocument();
    expect(within(historico).getByText("Anotado pelo tutor")).toBeInTheDocument();
    // Nome de veterinário preenchido sozinho pelo sistema não aparece.
    expect(within(historico).queryByText("Clínica Veterinária")).not.toBeInTheDocument();
  });

  it("não inventa raça, espécie, porte nem registro", async () => {
    renderizar("/saude?petId=8");
    const quadro = within(await situacao());

    expect(quadro.getByText("Como Mia está")).toBeInTheDocument();
    expect(screen.queryByText(/SRD|Cachorro|Médio|Dose regular/)).not.toBeInTheDocument();
    expect(quadro.getAllByText(/Nenhuma registrada/)).toHaveLength(3);
    expect(quadro.getByText("Não informado")).toBeInTheDocument();
    expect(screen.getByText("Nenhum registro de Mia ainda")).toBeInTheDocument();
  });

  it("não tem botão de o tutor preencher", async () => {
    renderizar();
    await situacao();

    const destinos = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(destinos.filter((href) => href.includes("/novo") || href.includes("/nova"))).toEqual([]);
  });

  it("troca de pet pela faixa verde", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderizar();
    await situacao();

    await user.click(screen.getByRole("button", { name: /^Mia/ }));

    expect(screen.getByRole("heading", { name: "Como Mia está" })).toBeInTheDocument();
  });

  it("mostra o número do pet, a clínica ligada e o pedido pendente", async () => {
    petsService.listClinicLinkRequests.mockResolvedValue([
      { id: 1, pet_id: 7, clinic_name: "Clínica Exemplo", status: "aprovado" },
      { id: 2, pet_id: 7, clinic_name: "Outra Clínica", status: "pendente" },
      { id: 3, pet_id: 8, clinic_name: "De outro pet", status: "aprovado" },
    ]);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderizar();
    const clinica = within((await screen.findByRole("heading", { name: "Clínica veterinária" })).closest("section"));

    expect(await clinica.findByText("Clínica Exemplo")).toBeInTheDocument();
    expect(clinica.getByText("7")).toBeInTheDocument();
    expect(clinica.queryByText("De outro pet")).not.toBeInTheDocument();
    expect(clinica.getByRole("link", { name: "Entrar na área da clínica" })).toHaveAttribute("href", "/clinica/entrar");

    await user.click(clinica.getByRole("button", { name: "Autorizar" }));
    expect(petsService.respondClinicLinkRequest).toHaveBeenCalledWith(2, "aprovar");
  });

  it("leva o endereço antigo do histórico para a mesma tela", async () => {
    renderizar("/historico-medico?petId=7");

    expect(await screen.findByRole("heading", { name: "Como Thor está" })).toBeInTheDocument();
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it("avisa quando não deu para carregar, sem dizer que não há pet", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    petsService.list.mockRejectedValue(new Error("fora"));
    renderizar();

    expect(await screen.findByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
    expect(screen.queryByText("Nenhum pet cadastrado ainda")).not.toBeInTheDocument();
  });
});
