import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import NewTask from "./NewTask";
import Tasks from "./Tasks";
import { addDays, icsFor, occursOn, todayISO, whatsappUrl } from "@/components/tasks/taskData";
import { getStoredUser, petsService } from "@/services/api";
import { readUserJSON, writeUserJSON } from "@/lib/userStorage";

vi.mock("@/services/api", () => ({
  petsService: { list: vi.fn() },
  getStoredUser: vi.fn(),
}));

vi.mock("@/lib/userStorage", () => ({
  readUserJSON: vi.fn(),
  writeUserJSON: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

const PETS = [
  { id: 1, nome: "Thor", especie: "Cachorro", raca: "Golden Retriever" },
  { id: 2, nome: "Mia", especie: "Gato", raca: "SRD" },
];

let store;
const renderPage = (entry = "/tasks") =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/tasks" element={<Tasks />}>
          <Route path="nova" element={<NewTask />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  store = [];
  petsService.list.mockResolvedValue(PETS);
  getStoredUser.mockReturnValue({ id: 9, telefone: "(62) 98888-0000" });
  readUserJSON.mockImplementation(() => store);
  writeUserJSON.mockImplementation((_, value) => {
    store = value;
  });
});

describe("Nova tarefa", () => {
  it("agenda uma atividade e já oferece o lembrete", async () => {
    const user = userEvent.setup();
    renderPage("/tasks/nova?atividade=passeio&pet=Thor");
    const dialog = within(screen.getByRole("dialog", { name: "Nova tarefa" }));
    expect(await dialog.findByRole("radio", { name: "Thor" })).toBeChecked();

    expect(dialog.getByRole("radio", { name: "Passeio" })).toBeChecked();
    await user.click(dialog.getByRole("radio", { name: "Almoço 12:00" }));
    await user.click(dialog.getByRole("radio", { name: "Todo dia" }));
    await user.click(screen.getByRole("button", { name: /Agendar/ }));

    expect(store).toEqual([
      expect.objectContaining({ label: "Passeio", petName: "Thor", time: "12:00", date: todayISO(), repeat: "daily" }),
    ]);
    // A janela fecha e a lista atrás já mostra a tarefa nova, com os lembretes abertos.
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Tarefas" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /Passeio/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Alarme na agenda/ })).toBeInTheDocument();
    const whats = screen.getByRole("link", { name: /Abrir no WhatsApp/ }).getAttribute("href");
    expect(whats).toContain("https://wa.me/5562988880000?text=");
    expect(decodeURIComponent(whats)).toContain("Passeio com Thor, hoje às 12:00");
  });

  it("mostra só atividades que combinam com o pet", async () => {
    const user = userEvent.setup();
    renderPage("/tasks/nova");
    await user.click(await screen.findByRole("radio", { name: "Mia" }));

    expect(screen.getByRole("radio", { name: "Brincar de varinha" })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Passeio" })).not.toBeInTheDocument();
  });

  it("não salva sem escolher a atividade", async () => {
    const user = userEvent.setup();
    renderPage("/tasks/nova");
    await user.click(await screen.findByRole("button", { name: /Agendar/ }));

    expect(toast.error).toHaveBeenCalledWith("Escolha o que vocês vão fazer");
    expect(store).toEqual([]);
    expect(screen.getByRole("dialog", { name: "Nova tarefa" })).toBeInTheDocument();
  });

  it("fecha a janela sem salvar e volta para o mesmo pet e dia", async () => {
    const user = userEvent.setup();
    renderPage(`/tasks/nova?pet=Mia&dia=${addDays(todayISO(), 1)}`);
    await user.click(screen.getByRole("button", { name: "Fechar" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Amanhã" })).toBeInTheDocument();
    expect(await screen.findByRole("region", { name: "Ideias para fazer com Mia" })).toBeInTheDocument();
    expect(store).toEqual([]);
  });

  it("aceita outro dia e outro horário", async () => {
    const user = userEvent.setup();
    const later = addDays(todayISO(), 5);
    renderPage("/tasks/nova?atividade=carinho");
    await user.click(within(screen.getByRole("radiogroup", { name: "Dia" })).getByRole("radio", { name: "Outro" }));
    fireEvent.change(screen.getByLabelText("Escolha o dia"), { target: { value: later } });
    await user.click(within(screen.getByRole("radiogroup", { name: "Horário" })).getByRole("radio", { name: "Outro" }));
    fireEvent.change(screen.getByLabelText("Escolha o horário"), { target: { value: "15:30" } });
    await user.click(screen.getByRole("button", { name: /Agendar/ }));

    expect(store[0]).toMatchObject({ date: later, time: "15:30", petName: "Todos os Pets" });
  });

  it("aceita uma atividade escrita pela pessoa, sem campo de remédio", async () => {
    const user = userEvent.setup();
    renderPage("/tasks/nova");
    await user.click(await screen.findByRole("radio", { name: "Outra" }));
    await user.type(screen.getByLabelText("Nome da atividade"), "Brincar no quintal");
    await user.click(screen.getByRole("button", { name: /Agendar/ }));

    expect(store[0]).toMatchObject({ label: "Brincar no quintal", category: "outro" });
    expect(screen.queryByText(/Saúde & Remédio/)).not.toBeInTheDocument();
  });
});

describe("Tarefas", () => {
  it("marca como feita no dia, mantendo tarefas antigas como rotina diária", async () => {
    store = [{ id: "a", label: "Ração da noite", petName: "Todos os Pets", category: "alimentacao", time: "19:00", done: false }];
    const user = userEvent.setup();
    renderPage();

    expect(screen.getByText("0 de 1 feitas")).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: /Ração da noite/ }));

    expect(screen.getByText("Dia completo!")).toBeInTheDocument();
    expect(store[0]).toMatchObject({ repeat: "daily", doneDates: [todayISO()] });
    expect(toast.success).toHaveBeenCalledWith("Dia completo!", expect.anything());
  });

  it("mostra no dia escolhido só o que está agendado para ele e não deixa concluir adiantado", async () => {
    const tomorrow = addDays(todayISO(), 1);
    store = [{ id: "b", label: "Banho", petName: "Thor", category: "higiene", time: "10:00", date: tomorrow, repeat: "none", doneDates: [] }];
    renderPage();
    const day = () => within(screen.getByRole("region", { name: "Hoje" }));
    expect(day().getByText(/Dia livre/)).toBeInTheDocument();

    renderPage(`/tasks?dia=${tomorrow}`);
    expect(screen.getByRole("checkbox", { name: /Banho/ })).toBeDisabled();
  });

  it("não tem mais a barra fixa e sugere ideias que levam ao agendamento", async () => {
    renderPage("/tasks?pet=Mia");
    const ideas = within(await screen.findByRole("region", { name: "Ideias para fazer com Mia" }));

    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(ideas.getByRole("link", { name: /Brincar de varinha/ })).toHaveAttribute(
      "href",
      "/tasks/nova?atividade=varinha&pet=Mia",
    );
  });
});

describe("lembretes", () => {
  const task = { id: "c", label: "Passeio", petName: "Thor", time: "12:00", date: "2026-12-14", repeat: "weekly", doneDates: [] };

  it("cria o arquivo de agenda com alarme na hora marcada", () => {
    const ics = icsFor(task, "2026-12-14");
    expect(ics).toContain("DTSTART:20261214T120000");
    expect(ics).toContain("RRULE:FREQ=WEEKLY");
    expect(ics).toContain("TRIGGER:PT0M");
  });

  it("repete no mesmo dia da semana", () => {
    expect(occursOn(task, "2026-12-21")).toBe(true);
    expect(occursOn(task, "2026-12-22")).toBe(false);
    expect(occursOn(task, "2026-12-07")).toBe(false);
  });

  it("sem telefone, deixa a pessoa escolher o contato no WhatsApp", () => {
    expect(whatsappUrl(task, "2026-12-14", "")).toContain("https://wa.me/?text=");
  });
});
