import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ClinicProvider, STORAGE_KEY } from "@/contexts/ClinicContext";
import { clinicService } from "@/services/api";
import { openAppointmentMenu, stubRadixForJsdom } from "@/test/clinicTestUtils";
import ClinicNewAppointment from "./ClinicNewAppointment";
import ClinicEditAppointment from "./ClinicEditAppointment";
import ClinicSchedule from "./ClinicSchedule";

// Edição e arquivamento de agendamentos pela agenda (#62 e refatoração de rotas dedicadas).

vi.mock("@/services/api", () => ({
  getClinicAuthToken: () => null,
  clinicService: {
    getCurrentClinic: () => null,
    isAuthenticated: () => false,
    getProfile: vi.fn().mockResolvedValue(null),
    listPatients: vi.fn().mockResolvedValue([]),
    getSpecies: vi.fn().mockResolvedValue(["Cão", "Gato"]),
    createAppointment: vi.fn().mockResolvedValue({}),
    updateAppointment: vi.fn().mockResolvedValue({}),
    deleteAppointment: vi.fn().mockResolvedValue(null),
    updateAppointmentStatus: vi.fn().mockResolvedValue({}),
    concludeAppointment: vi.fn().mockResolvedValue({}),
  },
}));

const today = new Date().toISOString().split("T")[0];

const seed = () =>
  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: 1,
      profile: { name: "Clínica Vet Vida", services: ["Consulta clínica", "Vacinação"], team: ["Dra. Sofia"], hours: [] },
      appointments: [
        {
          id: "app-1",
          date: today,
          time: "09:00",
          petName: "Thor",
          species: "Cão",
          breed: "Labrador",
          tutor: "Ana",
          phone: "(11) 99999-0000",
          service: "Consulta clínica",
          vet: "Dra. Sofia",
          status: "Confirmado",
          priority: "Rotina",
          notes: "",
        },
      ],
      patients: [],
    }),
  );

const renderSchedule = () =>
  render(
    <MemoryRouter initialEntries={["/clinica/agenda"]}>
      <ClinicProvider>
        <Routes>
          <Route path="/clinica/agenda" element={<ClinicSchedule />} />
          <Route path="/clinica/agenda/novo" element={<ClinicNewAppointment />} />
          <Route path="/clinica/agenda/editar/:id" element={<ClinicEditAppointment />} />
        </Routes>
      </ClinicProvider>
    </MemoryRouter>,
  );

beforeAll(stubRadixForJsdom);
beforeEach(() => {
  window.localStorage.clear();
  seed();
});

describe("ClinicSchedule — editar e arquivar agendamento (#62 e páginas dedicadas)", () => {
  it("abre a página de edição com dados preenchidos, salva o novo horário e reflete na lista", async () => {
    renderSchedule();

    openAppointmentMenu("Thor");
    fireEvent.click(screen.getByRole("menuitem", { name: "Editar atendimento de Thor" }));
    expect(await screen.findByText("Editar atendimento: Thor")).toBeInTheDocument();
    expect(screen.getByLabelText("Pet")).toHaveValue("Thor");
    expect(screen.getByLabelText("Tutor")).toHaveValue("Ana");

    const hora = screen.getByLabelText("Horário");
    expect(hora).toHaveValue("09:00");
    fireEvent.change(hora, { target: { value: "11:30" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(screen.getByText("11:30")).toBeInTheDocument());
    expect(screen.queryByText("09:00")).not.toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)).appointments[0].time).toBe("11:30");
  });

  it("não deixa salvar a edição com campo obrigatório vazio", async () => {
    renderSchedule();

    openAppointmentMenu("Thor");
    fireEvent.click(screen.getByRole("menuitem", { name: "Editar atendimento de Thor" }));
    expect(await screen.findByText("Editar atendimento: Thor")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Tutor"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

    expect(await screen.findByText("Informe o nome do tutor.")).toBeInTheDocument();
  });

  it("voltar da página de edição e clicar em 'Novo atendimento' abre a página com formulário vazio", async () => {
    renderSchedule();

    openAppointmentMenu("Thor");
    fireEvent.click(screen.getByRole("menuitem", { name: "Editar atendimento de Thor" }));
    expect(await screen.findByText("Editar atendimento: Thor")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Voltar para a agenda" }));
    expect(await screen.findByText("Atendimentos de hoje")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Novo atendimento/i }));
    expect(await screen.findByText("Agendar atendimento")).toBeInTheDocument();
    expect(screen.getByLabelText("Pet")).toHaveValue("");
  });

  it("arquivar pede confirmação inline; sem servidor, o atendimento continua na agenda", async () => {
    renderSchedule();

    openAppointmentMenu("Thor");
    fireEvent.click(screen.getByRole("menuitem", { name: "Arquivar atendimento de Thor" }));
    const confirm = await screen.findByRole("alertdialog");
    expect(within(confirm).getByText("Arquivar este atendimento?")).toBeInTheDocument();
    expect(within(confirm).getByText(/continua guardado/)).toBeInTheDocument();

    fireEvent.click(within(confirm).getByRole("button", { name: "Manter" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.getByText("Thor")).toBeInTheDocument();

    openAppointmentMenu("Thor");
    fireEvent.click(screen.getByRole("menuitem", { name: "Arquivar atendimento de Thor" }));
    const confirm2 = await screen.findByRole("alertdialog");
    fireEvent.click(within(confirm2).getByRole("button", { name: "Arquivar" }));

    // Sem o ok do servidor nada é arquivado: o atendimento continua na agenda e no navegador.
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.getByText("Thor")).toBeInTheDocument();
    expect(clinicService.deleteAppointment).not.toHaveBeenCalled();
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)).appointments).toHaveLength(1);
  });
});
