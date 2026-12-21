import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { ClinicProvider } from "@/contexts/ClinicContext";
import { clinicService } from "@/services/api";
import { ARQUIVAR, CODIGO_DO_PET } from "@/lib/clinicProtecoes";
import { openAppointmentMenu, stubRadixForJsdom } from "@/test/clinicTestUtils";
import ClinicPatients from "./ClinicPatients";
import ClinicSchedule from "./ClinicSchedule";

// Proteções da clínica nas telas, com o servidor simulado pelo combinado:
// arquivar (DELETE), lista de arquivados, restaurar e pedido de vínculo só pelo código do QR.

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
    getSpecies: vi.fn(),
    updateAppointment: vi.fn(),
    updateAppointmentStatus: vi.fn(),
    deleteAppointment: vi.fn(),
    deletePatient: vi.fn(),
    listArchivedAppointments: vi.fn(),
    restoreAppointment: vi.fn(),
    requestPetLink: vi.fn(),
  },
}));

const hoje = new Date().toISOString().split("T")[0];
const erro = (status, message) => Object.assign(new Error(message), { status });

const atendimento = (id, extra = {}) => ({
  id,
  pet_name: "Thor",
  species: "Cão",
  breed: "Labrador",
  tutor: "Ana Exemplo",
  phone: "(11) 99999-0000",
  service: "Consulta clínica",
  vet: "Dra. Exemplo",
  date: hoje,
  time: "09:00",
  status: "Confirmado",
  ...extra,
});

const paciente = (extra = {}) => ({
  id: "31",
  name: "Thor",
  species: "Cão",
  breed: "Labrador",
  age: "3 anos",
  weight: "12 kg",
  tutor: "Ana Exemplo",
  phone: "(11) 99999-0000",
  photo: null,
  linked_pet_id: null,
  alerts: [],
  history: [],
  lastVisit: hoje,
  ...extra,
});

const tela = (caminho, elemento) =>
  render(
    <MemoryRouter initialEntries={[caminho]}>
      <ClinicProvider>
        <Routes>
          <Route path={caminho} element={elemento} />
          <Route path="*" element={<p>outra página</p>} />
        </Routes>
      </ClinicProvider>
    </MemoryRouter>,
  );

beforeAll(stubRadixForJsdom);
beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  clinicService.isAuthenticated.mockReturnValue(true);
  clinicService.getProfile.mockResolvedValue({ id: 7, nome: "Clínica Teste", email: "clinica@clinica.exemplo" });
  clinicService.listAppointments.mockResolvedValue([atendimento(31)]);
  clinicService.listPatients.mockResolvedValue([paciente()]);
  clinicService.listVeterinarians.mockResolvedValue([]);
  clinicService.getSpecies.mockResolvedValue(["Cão", "Gato"]);
  clinicService.listArchivedAppointments.mockResolvedValue([]);
  clinicService.deleteAppointment.mockResolvedValue(null);
  clinicService.deletePatient.mockResolvedValue({ message: "Paciente arquivado.", arquivados: 1 });
  clinicService.restoreAppointment.mockResolvedValue(atendimento(31));
  clinicService.requestPetLink.mockResolvedValue({ id: 1, status: "pendente", pet_name: "Thor", pet_species: "Cão" });
});

describe("Agenda: arquivar atendimento", () => {
  const pedirArquivar = async () => {
    tela("/clinica/agenda", <ClinicSchedule />);
    await screen.findByText("Thor");
    openAppointmentMenu("Thor");
    fireEvent.click(screen.getByRole("menuitem", { name: "Arquivar atendimento de Thor" }));
    return screen.findByRole("alertdialog", { name: "Confirmar arquivamento de atendimento" });
  };

  it("o menu não fala mais em excluir e a confirmação diz que o atendimento continua guardado", async () => {
    const confirma = await pedirArquivar();

    expect(screen.queryByText(/Excluir/)).not.toBeInTheDocument();
    expect(within(confirma).getByText("Arquivar este atendimento?")).toBeInTheDocument();
    expect(within(confirma).getByText(new RegExp(ARQUIVAR.atendimento))).toBeInTheDocument();
    // O foco vai para a opção que não muda nada; Esc também mantém.
    expect(within(confirma).getByRole("button", { name: "Manter" })).toHaveFocus();
    fireEvent.keyDown(confirma, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.getByText("Thor")).toBeInTheDocument();
    expect(clinicService.deleteAppointment).not.toHaveBeenCalled();
  });

  it("só tira da agenda depois do ok do servidor e oferece Desfazer no aviso", async () => {
    let liberar;
    clinicService.deleteAppointment.mockReturnValue(new Promise((ok) => (liberar = ok)));
    const confirma = await pedirArquivar();

    fireEvent.click(within(confirma).getByRole("button", { name: "Arquivar" }));
    await waitFor(() => expect(clinicService.deleteAppointment).toHaveBeenCalledWith(31));
    // Enquanto o servidor não responde, o atendimento continua na tela e o botão mostra que está enviando.
    expect(screen.getByText("Thor")).toBeInTheDocument();
    expect(within(confirma).getByRole("button", { name: "Arquivando..." })).toBeDisabled();

    liberar(null);
    await waitFor(() => expect(screen.queryByText("Thor")).not.toBeInTheDocument());
    expect(toast).toHaveBeenCalledWith(
      "Atendimento arquivado",
      expect.objectContaining({ action: expect.objectContaining({ label: "Desfazer" }) }),
    );

    // "Desfazer" restaura no servidor e recarrega a agenda.
    clinicService.listAppointments.mockResolvedValue([atendimento(31)]);
    await toast.mock.calls[0][1].action.onClick();
    expect(clinicService.restoreAppointment).toHaveBeenCalledWith(31, undefined);
    expect(await screen.findByText("Thor")).toBeInTheDocument();
  });

  it("se o servidor recusar, o atendimento continua na agenda", async () => {
    clinicService.deleteAppointment.mockRejectedValue(erro(500, "Erro no servidor."));
    const confirma = await pedirArquivar();

    fireEvent.click(within(confirma).getByRole("button", { name: "Arquivar" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getByText("Thor")).toBeInTheDocument();
    expect(toast).not.toHaveBeenCalledWith("Atendimento arquivado", expect.anything());
  });

  it("servidor antigo, sem a lista de arquivados: nada é enviado para apagar", async () => {
    clinicService.listArchivedAppointments.mockRejectedValue(erro(404, "Not Found"));
    const confirma = await pedirArquivar();

    fireEvent.click(within(confirma).getByRole("button", { name: "Arquivar" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(clinicService.deleteAppointment).not.toHaveBeenCalled();
    expect(screen.getByText("Thor")).toBeInTheDocument();
  });
});

describe("Agenda: lista de arquivados", () => {
  const abrirArquivados = async () => {
    tela("/clinica/agenda", <ClinicSchedule />);
    await screen.findByText("Thor");
    await userEvent.click(screen.getByRole("button", { name: "Arquivados" }));
    return screen.findByRole("dialog", { name: "Atendimentos arquivados" });
  };

  it("mostra os arquivados e restaura um deles", async () => {
    clinicService.listArchivedAppointments.mockResolvedValue([
      atendimento(40, { pet_name: "Mel", tutor: "Beto Exemplo", service: "Vacinação", arquivado_em: "2026-12-21T15:00:00Z" }),
    ]);
    const lista = await abrirArquivados();

    expect(await within(lista).findByText("Mel")).toBeInTheDocument();
    expect(within(lista).getByText("1 atendimento arquivado")).toBeInTheDocument();
    expect(within(lista).getByText(/Arquivado em 21\/12\/2026 às \d{2}:\d{2}/)).toBeInTheDocument();

    await userEvent.click(within(lista).getByRole("button", { name: "Restaurar atendimento de Mel" }));

    await waitFor(() => expect(clinicService.restoreAppointment).toHaveBeenCalledWith(40, undefined));
    await waitFor(() => expect(within(lista).queryByText("Mel")).not.toBeInTheDocument());
    expect(within(lista).getByText("Nada arquivado")).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith("Atendimento de Mel voltou para a agenda.");
  });

  it("lista vazia e falha de leitura têm texto próprio, com Tentar de novo", async () => {
    clinicService.listArchivedAppointments.mockRejectedValue(erro(500, "Erro no servidor."));
    const lista = await abrirArquivados();

    expect(await within(lista).findByRole("alert")).toHaveTextContent("Não foi possível abrir a lista de arquivados.");

    clinicService.listArchivedAppointments.mockResolvedValue([]);
    await userEvent.click(within(lista).getByRole("button", { name: "Tentar de novo" }));
    expect(await within(lista).findByText("Nada arquivado")).toBeInTheDocument();
  });
});

describe("Pacientes: arquivar", () => {
  const pedirArquivar = async () => {
    tela("/clinica/pacientes", <ClinicPatients />);
    await screen.findByText("Thor");
    fireEvent.keyDown(screen.getByRole("button", { name: "Mais ações de Thor" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("menuitem", { name: "Arquivar paciente" }));
    return screen.findByRole("alertdialog");
  };

  it("paciente sem vínculo: texto sem vínculo, some só depois do ok e o aviso traz Desfazer", async () => {
    clinicService.listAppointments.mockResolvedValue([atendimento(31), atendimento(32, { time: "11:00" })]);
    const confirma = await pedirArquivar();

    expect(within(confirma).getByText("Arquivar paciente Thor?")).toBeInTheDocument();
    expect(confirma).toHaveTextContent(
      "O paciente sai das listas, mas os registros ficam guardados e podem ser restaurados. Se houver pedido ou vínculo desta ficha com o tutor, ele é encerrado e restaurar não o devolve.",
    );
    expect(within(confirma).queryByText(/vínculo com o tutor é encerrado/)).not.toBeInTheDocument();

    fireEvent.click(within(confirma).getByRole("button", { name: "Arquivar paciente" }));

    await waitFor(() => expect(clinicService.deletePatient).toHaveBeenCalledWith("31"));
    await waitFor(() => expect(screen.queryByText("Thor")).not.toBeInTheDocument());
    expect(toast).toHaveBeenCalledWith(
      "Paciente Thor arquivado",
      expect.objectContaining({ action: expect.objectContaining({ label: "Desfazer" }) }),
    );

    // "Desfazer" pede a ficha inteira de volta.
    await toast.mock.calls[0][1].action.onClick();
    expect(clinicService.restoreAppointment).toHaveBeenCalledWith(31, { paciente: true });
  });

  it("paciente com vínculo: avisa que o vínculo é encerrado e que restaurar não o devolve", async () => {
    clinicService.listPatients.mockResolvedValue([paciente({ linked_pet_id: 5 })]);
    const confirma = await pedirArquivar();

    expect(within(confirma).getByText(new RegExp(ARQUIVAR.pacienteComVinculo))).toBeInTheDocument();

    fireEvent.click(within(confirma).getByRole("button", { name: "Manter" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(clinicService.deletePatient).not.toHaveBeenCalled();
    expect(screen.getByText("Thor")).toBeInTheDocument();
  });

  it("se o servidor recusar, o paciente continua na lista", async () => {
    clinicService.deletePatient.mockRejectedValue(erro(500, "Erro no servidor."));
    const confirma = await pedirArquivar();

    fireEvent.click(within(confirma).getByRole("button", { name: "Arquivar paciente" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getByText("Thor")).toBeInTheDocument();
  });

  it("lista de arquivados junta por ficha e restaura a ficha inteira", async () => {
    clinicService.listArchivedAppointments.mockResolvedValue([
      atendimento(40, { pet_name: "Mel", species: "Gato", tutor: "Beto Exemplo", arquivado_em: "2026-12-21T14:30:00" }),
      atendimento(41, { pet_name: "Mel", species: "Gato", tutor: "Beto Exemplo", arquivado_em: "2026-12-21T14:30:00" }),
      // Thor continua na lista de pacientes: não aparece como paciente arquivado.
      atendimento(42, { arquivado_em: "2026-12-20T10:00:00" }),
    ]);
    tela("/clinica/pacientes", <ClinicPatients />);
    await screen.findByText("Thor");

    await userEvent.click(screen.getByRole("button", { name: "Arquivados" }));
    const lista = await screen.findByRole("dialog", { name: "Pacientes arquivados" });

    expect(await within(lista).findByText("Mel")).toBeInTheDocument();
    expect(within(lista).getByText("1 paciente arquivado")).toBeInTheDocument();
    expect(within(lista).getByText("2 atendimentos guardados")).toBeInTheDocument();
    expect(within(lista).getByText(/Restaurar não devolve o vínculo com o tutor/)).toBeInTheDocument();

    clinicService.listArchivedAppointments.mockResolvedValue([]);
    await userEvent.click(within(lista).getByRole("button", { name: "Restaurar paciente Mel" }));

    await waitFor(() => expect(clinicService.restoreAppointment).toHaveBeenCalledWith(40, { paciente: true }));
    await waitFor(() => expect(within(lista).queryByText("Mel")).not.toBeInTheDocument());
  });
});

describe("Pacientes: pedido de vínculo só pelo código do QR", () => {
  const CODIGO = "0123456789abcdef0123456789abcdef";

  const abrirPedido = async () => {
    tela("/clinica/pacientes", <ClinicPatients />);
    await userEvent.click(await screen.findByRole("button", { name: "Ver ficha de Thor" }));
    await userEvent.click(await screen.findByRole("button", { name: "Vincular ao tutor" }));
    expect(
      await screen.findByText(
        'Peça ao tutor o link do Cartão Animal do pet: é só tocar em "Copiar link" e enviar para você. O tutor recebe o pedido e precisa aprovar.',
      ),
    ).toBeInTheDocument();
    return screen.findByLabelText("Código do QR do pet");
  };
  const enviar = () => userEvent.click(screen.getByRole("button", { name: "Enviar solicitação" }));

  it("número sozinho não é enviado e a tela explica que é preciso o código", async () => {
    const campo = await abrirPedido();

    await userEvent.type(campo, "42");
    await enviar();

    expect(await screen.findByRole("alert")).toHaveTextContent(CODIGO_DO_PET.numero);
    expect(campo).toHaveAttribute("aria-invalid", "true");
    expect(campo).toHaveFocus();
    expect(clinicService.requestPetLink).not.toHaveBeenCalled();
  });

  it("campo vazio pede o link ou o código", async () => {
    await abrirPedido();
    await enviar();

    expect(await screen.findByRole("alert")).toHaveTextContent(CODIGO_DO_PET.vazio);
    expect(clinicService.requestPetLink).not.toHaveBeenCalled();
  });

  it("link do cartão colado: envia só o código que está nele", async () => {
    const campo = await abrirPedido();

    fireEvent.change(campo, { target: { value: `https://livepet.exemplo/cartao?token=${CODIGO}` } });
    await enviar();

    await waitFor(() =>
      expect(clinicService.requestPetLink).toHaveBeenCalledWith(
        expect.objectContaining({ pet_identifier: CODIGO, local_patient_id: "31" }),
      ),
    );
    // Antes da aprovação só vêm nome e espécie: a tela usa só isso e não quebra.
    expect(toast.success).toHaveBeenCalledWith("Pedido enviado ao tutor de Thor, Cão.", expect.anything());
    await waitFor(() => expect(screen.queryByLabelText("Código do QR do pet")).not.toBeInTheDocument());
  });

  it("link de outro lugar com ?token= não é enviado e a tela pede o link do Cartão Animal", async () => {
    const campo = await abrirPedido();

    fireEvent.change(campo, { target: { value: "https://outro-servico.exemplo/entrar?token=segredo-de-outro-lugar" } });
    await enviar();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Este link não traz o código do pet. Peça ao tutor o link copiado no Cartão Animal.",
    );
    expect(campo).toHaveAttribute("aria-invalid", "true");
    expect(clinicService.requestPetLink).not.toHaveBeenCalled();
  });

  it("resposta sem nenhum dado do pet também não quebra a tela", async () => {
    clinicService.requestPetLink.mockResolvedValue({ id: 2, status: "pendente", pet_id: null, pet_photo: null, tutor_name: null });
    const campo = await abrirPedido();

    fireEvent.change(campo, { target: { value: CODIGO } });
    await enviar();

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Pedido enviado ao tutor.", expect.anything()));
  });

  it("404 e 429 têm texto claro e o pedido continua aberto para corrigir", async () => {
    const campo = await abrirPedido();
    fireEvent.change(campo, { target: { value: CODIGO } });

    clinicService.requestPetLink.mockRejectedValue(erro(404, "Pet não encontrado no LivePet. Confira o código do pet."));
    await enviar();
    expect(await screen.findByRole("alert")).toHaveTextContent(CODIGO_DO_PET.naoAchado);

    clinicService.requestPetLink.mockRejectedValue(erro(429, "Muitos pedidos de vínculo seguidos."));
    await enviar();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(CODIGO_DO_PET.limite));
    expect(screen.getByLabelText("Código do QR do pet")).toBeInTheDocument();
  });

  it("depois de recusado ou desfeito, explica a espera de 7 dias em vez do limite por hora", async () => {
    const campo = await abrirPedido();
    fireEvent.change(campo, { target: { value: CODIGO } });

    clinicService.requestPetLink.mockRejectedValue(
      erro(429, "Este pet não aceitou o vínculo há pouco tempo. Espere 7 dias para pedir de novo."),
    );
    await enviar();
    const aviso = await screen.findByRole("alert");
    expect(aviso).toHaveTextContent(
      "Ainda não dá para pedir o vínculo deste pet. Depois de uma recusa ou de um vínculo desfeito, a espera é de 7 dias.",
    );
    expect(aviso).not.toHaveTextContent("20 pedidos por hora");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("se o pet já tem vínculo aprovado, avisa que nenhum pedido novo foi enviado", async () => {
    clinicService.requestPetLink.mockResolvedValue({ id: 9, status: "aprovado", pet_id: 4, pet_name: "Thor", pet_species: "Cão" });
    const campo = await abrirPedido();
    const antes = clinicService.listPatients.mock.calls.length;

    fireEvent.change(campo, { target: { value: CODIGO } });
    await enviar();

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Thor já está vinculado à clínica.",
        expect.objectContaining({ description: "O tutor já tinha aprovado. Nenhum pedido novo foi enviado." }),
      ),
    );
    expect(toast.success).not.toHaveBeenCalledWith(expect.stringMatching(/^Pedido enviado/), expect.anything());
    // A lista é lida de novo para a ficha aparecer com o vínculo.
    await waitFor(() => expect(clinicService.listPatients.mock.calls.length).toBeGreaterThan(antes));
  });
});

describe("Pacientes: depois que o tutor desfaz o vínculo", () => {
  it("a ficha abre sem foto, sem raça e sem vínculo, e oferece novo pedido", async () => {
    clinicService.listPatients.mockResolvedValue([
      paciente({ linked_pet_id: null, photo: null, breed: null, age: null, weight: null }),
    ]);
    tela("/clinica/pacientes", <ClinicPatients />);

    await userEvent.click(await screen.findByRole("button", { name: "Ver ficha de Thor" }));
    const ficha = await screen.findByRole("dialog");

    expect(screen.queryByText("LivePet Conectado")).not.toBeInTheDocument();
    expect(within(ficha).queryByText("Oficial Conectado")).not.toBeInTheDocument();
    expect(within(ficha).queryByRole("img", { name: "Foto de Thor" })).not.toBeInTheDocument();
    expect(within(ficha).getByRole("button", { name: "Vincular ao tutor" })).toBeInTheDocument();
  });
});
