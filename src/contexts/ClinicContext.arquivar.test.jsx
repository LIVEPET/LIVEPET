import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { clinicService } from "@/services/api";
import { ClinicProvider, useClinic } from "./ClinicContext";

// Arquivar e restaurar no contexto da clínica, com o servidor simulado pelo combinado:
// DELETE arquiva, GET /agendamentos/arquivados lista, POST /agendamentos/{id}/restaurar devolve, 409 = já mudou.

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

vi.mock("@/services/api", () => ({
  getClinicAuthToken: () => "token-clinica",
  clinicService: {
    isAuthenticated: vi.fn(() => true),
    getCurrentClinic: vi.fn(() => ({ id: 7, nome: "Clínica Teste" })),
    getProfile: vi.fn(),
    listAppointments: vi.fn(),
    listPatients: vi.fn(),
    listVeterinarians: vi.fn(),
    updateAppointment: vi.fn(),
    deleteAppointment: vi.fn(),
    deletePatient: vi.fn(),
    listArchivedAppointments: vi.fn(),
    restoreAppointment: vi.fn(),
  },
}));

const wrapper = ({ children }) => <ClinicProvider>{children}</ClinicProvider>;

const erro = (status, message) => Object.assign(new Error(message), { status });

const atendimento = (id, extra = {}) => ({
  id,
  pet_name: "Mel",
  species: "Gato",
  tutor: "Beto",
  phone: "(11) 98888-0000",
  service: "Vacina",
  vet: "Dra. Exemplo",
  date: "2026-12-21",
  time: "10:00",
  status: "Confirmado",
  ...extra,
});

const montar = async () => {
  const hook = renderHook(() => useClinic(), { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
};

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  clinicService.isAuthenticated.mockReturnValue(true);
  clinicService.getProfile.mockResolvedValue({ id: 7, nome: "Clínica Teste", email: "clinica@clinica.exemplo" });
  clinicService.listAppointments.mockResolvedValue([atendimento(31)]);
  clinicService.listPatients.mockResolvedValue([]);
  clinicService.listVeterinarians.mockResolvedValue([]);
  clinicService.listArchivedAppointments.mockResolvedValue([]);
  clinicService.deleteAppointment.mockResolvedValue(null);
  clinicService.deletePatient.mockResolvedValue({ message: "Paciente arquivado.", arquivados: 2 });
  clinicService.restoreAppointment.mockResolvedValue(atendimento(31));
});
afterEach(() => vi.restoreAllMocks());

describe("Arquivar atendimento", () => {
  it("o atendimento continua na tela enquanto o servidor não responde e some só depois do ok", async () => {
    let liberar;
    clinicService.deleteAppointment.mockReturnValue(new Promise((ok) => (liberar = ok)));
    const { result } = await montar();

    let pedido;
    act(() => {
      pedido = result.current.archiveAppointment(31);
    });
    await waitFor(() => expect(clinicService.deleteAppointment).toHaveBeenCalledWith(31));
    expect(result.current.appointments).toHaveLength(1);

    let resposta;
    await act(async () => {
      liberar(null);
      resposta = await pedido;
    });
    expect(resposta).toEqual({ ok: true, serverId: 31 });
    expect(result.current.appointments).toEqual([]);
  });

  it("servidor sem a lista de arquivados: nada é enviado e o atendimento continua", async () => {
    clinicService.listArchivedAppointments.mockRejectedValue(erro(404, "Not Found"));
    const { result } = await montar();

    let resposta;
    await act(async () => {
      resposta = await result.current.archiveAppointment(31);
    });

    expect(resposta).toEqual({ ok: false });
    expect(clinicService.deleteAppointment).not.toHaveBeenCalled();
    expect(result.current.appointments).toHaveLength(1);
    expect(toast.error).toHaveBeenCalledWith(
      "Não foi possível arquivar o atendimento.",
      expect.objectContaining({ description: expect.stringMatching(/ainda não está disponível/) }),
    );
  });

  it("falha do servidor ao arquivar: avisa, mantém na tela e recarrega se o atendimento já mudou", async () => {
    clinicService.deleteAppointment.mockRejectedValue(erro(404, "Atendimento não encontrado."));
    const { result } = await montar();
    const leituras = clinicService.listAppointments.mock.calls.length;

    let resposta;
    await act(async () => {
      resposta = await result.current.archiveAppointment(31);
    });

    expect(resposta).toEqual({ ok: false });
    expect(result.current.appointments).toHaveLength(1);
    expect(toast.error).toHaveBeenCalledWith(
      "Não foi possível arquivar o atendimento.",
      expect.objectContaining({ description: "Atendimento não encontrado." }),
    );
    await waitFor(() => expect(clinicService.listAppointments.mock.calls.length).toBeGreaterThan(leituras));
  });

  it("atendimento que só existe no navegador não é arquivado", async () => {
    clinicService.listAppointments.mockResolvedValue([]);
    localStorage.setItem(
      "livepet_clinic_data",
      JSON.stringify({
        version: 1,
        profile: {},
        appointments: [{ id: "local-1", petName: "Thor", tutor: "Ana", time: "09:00", date: "2026-12-21", status: "Confirmado" }],
        patients: [],
      }),
    );
    const { result } = await montar();

    let resposta;
    await act(async () => {
      resposta = await result.current.archiveAppointment("local-1");
    });

    expect(resposta).toEqual({ ok: false });
    expect(clinicService.deleteAppointment).not.toHaveBeenCalled();
  });
});

describe("Lista de arquivados e restaurar", () => {
  it("lista os arquivados no formato da tela, com a data em que foram arquivados", async () => {
    clinicService.listArchivedAppointments.mockResolvedValue([
      atendimento(40, { pet_name: "Thor", tutor: "Ana", arquivado_em: "2026-12-21T14:30:00" }),
    ]);
    const { result } = await montar();

    let lista;
    await act(async () => {
      lista = await result.current.listArchivedAppointments();
    });

    expect(lista).toEqual([
      expect.objectContaining({ id: 40, petName: "Thor", tutor: "Ana", arquivadoEm: "2026-12-21T14:30:00" }),
    ]);
  });

  it("restaurar chama o servidor e recarrega a agenda", async () => {
    const { result } = await montar();
    const leituras = clinicService.listAppointments.mock.calls.length;

    let resposta;
    await act(async () => {
      resposta = await result.current.restoreAppointments([40]);
    });

    expect(clinicService.restoreAppointment).toHaveBeenCalledWith(40, undefined);
    expect(resposta).toEqual({ ok: true, restaurados: 1, falhas: 0 });
    expect(clinicService.listAppointments.mock.calls.length).toBeGreaterThan(leituras);
  });

  it("409 ao restaurar quer dizer que já voltou: conta como restaurado, sem aviso de erro", async () => {
    clinicService.restoreAppointment.mockRejectedValue(erro(409, "Este atendimento já foi restaurado."));
    const { result } = await montar();

    let resposta;
    await act(async () => {
      resposta = await result.current.restoreAppointments([40]);
    });

    expect(resposta.ok).toBe(true);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("falha ao restaurar vira aviso e não conta como restaurado", async () => {
    clinicService.restoreAppointment.mockRejectedValue(erro(500, "Erro no servidor."));
    const { result } = await montar();

    let resposta;
    await act(async () => {
      resposta = await result.current.restoreAppointments([40]);
    });

    expect(resposta).toEqual({ ok: false, restaurados: 0, falhas: 1 });
    expect(toast.error).toHaveBeenCalledWith("Não foi possível restaurar.", expect.anything());
  });

  it("restaurar a ficha: pede a ficha inteira e depois só o que ainda ficou arquivado", async () => {
    clinicService.listArchivedAppointments.mockResolvedValue([atendimento(42)]);
    const { result } = await montar();

    await act(async () => {
      await result.current.restoreAppointments([40, 41, 42], { paciente: true });
    });

    expect(clinicService.restoreAppointment.mock.calls).toEqual([
      [40, { paciente: true }],
      [42, undefined],
    ]);
  });
});

describe("Arquivar paciente", () => {
  beforeEach(() => {
    clinicService.listPatients.mockResolvedValue([{ id: "31", name: "Mel", tutor: "Beto", history: [], alerts: [] }]);
    clinicService.listAppointments.mockResolvedValue([atendimento(31), atendimento(32, { time: "11:00" })]);
  });

  it("some da lista só depois do ok e devolve os atendimentos da ficha para o Desfazer", async () => {
    const { result } = await montar();
    expect(result.current.patients).toHaveLength(1);

    let resposta;
    await act(async () => {
      resposta = await result.current.archivePatient("31");
    });

    expect(clinicService.deletePatient).toHaveBeenCalledWith("31");
    expect(resposta).toEqual({ ok: true, appointmentIds: [31, 32] });
    expect(result.current.patients).toEqual([]);
    expect(result.current.appointments).toEqual([]);
  });

  it("falha do servidor: o paciente e os atendimentos continuam na tela", async () => {
    clinicService.deletePatient.mockRejectedValue(erro(500, "Erro no servidor."));
    const { result } = await montar();

    let resposta;
    await act(async () => {
      resposta = await result.current.archivePatient("31");
    });

    expect(resposta).toEqual({ ok: false });
    expect(result.current.patients).toHaveLength(1);
    expect(result.current.appointments).toHaveLength(2);
    expect(toast.error).toHaveBeenCalledWith("Não foi possível arquivar o paciente.", expect.anything());
  });

  it("servidor sem a lista de arquivados: o paciente não é enviado para apagar", async () => {
    clinicService.listArchivedAppointments.mockRejectedValue(erro(405, "Method Not Allowed"));
    const { result } = await montar();

    await act(async () => {
      await result.current.archivePatient("31");
    });

    expect(clinicService.deletePatient).not.toHaveBeenCalled();
    expect(result.current.patients).toHaveLength(1);
  });
});

describe("Registro que mudou no servidor", () => {
  it("editar um atendimento arquivado em outro aparelho (409) avisa e recarrega a agenda", async () => {
    clinicService.updateAppointment.mockRejectedValue(
      erro(409, "Este atendimento está arquivado. Restaure para poder alterar."),
    );
    const { result } = await montar();
    const leituras = clinicService.listAppointments.mock.calls.length;

    await act(async () => {
      await result.current.updateAppointment(31, { time: "14:30" });
    });

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    await waitFor(() => expect(clinicService.listAppointments.mock.calls.length).toBeGreaterThan(leituras));
  });

  it("vínculo desfeito pelo tutor: a foto e o vínculo guardados no navegador não voltam para a tela", async () => {
    localStorage.setItem(
      "livepet_clinic_data",
      JSON.stringify({
        version: 1,
        profile: {},
        appointments: [],
        patients: [
          { id: "31", name: "Mel", tutor: "Beto", linked_pet_id: 5, photo: "https://fotos.exemplo/mel.jpg", history: [], alerts: [] },
        ],
      }),
    );
    clinicService.listPatients.mockResolvedValue([
      { id: "31", name: "Mel", tutor: "Beto", linked_pet_id: null, photo: null, history: [], alerts: [] },
    ]);
    const { result } = await montar();

    expect(result.current.patients).toHaveLength(1);
    expect(result.current.patients[0].linked_pet_id).toBeNull();
    expect(result.current.patients[0].photo).toBeFalsy();
  });
});
