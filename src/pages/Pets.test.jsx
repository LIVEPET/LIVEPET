import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Pets from "./Pets";
import { getStoredUser, petsService } from "@/services/api";
import { toast } from "sonner";

vi.mock("@/services/api", () => ({
  getStoredUser: vi.fn(() => ({ id: 7 })),
  petsService: {
    list: vi.fn(),
    listClinicLinkRequests: vi.fn(),
    respondClinicLinkRequest: vi.fn(),
    undoClinicLink: vi.fn(),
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

describe("Pets: clínicas com acesso e desfazer vínculo", () => {
  const pedido = (extra) => ({
    id: 10,
    clinic_id: 3,
    clinic_name: "Clínica Bicho Bom",
    pet_id: 1,
    pet_name: "Thor",
    pet_species: "Cachorro",
    pet_breed: null,
    pet_photo: null,
    status: "aprovado",
    ...extra,
  });
  // Com a confirmação aberta, o resto da tela fica escondido do leitor de tela: por isso "hidden".
  const acesso = (pet = "Thor") =>
    screen.getByRole("region", { name: `Clínicas com acesso a ${pet}`, hidden: true });
  const botao = (clinica = "Clínica Bicho Bom") =>
    screen.getByRole("button", { name: `Desfazer vínculo de Thor com ${clinica}` });

  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    getStoredUser.mockReturnValue({ id: 7 });
  });

  it("lista só as clínicas aprovadas do pet escolhido, uma linha por clínica", async () => {
    petsService.listClinicLinkRequests.mockResolvedValue([
      pedido(),
      pedido({ id: 11 }),
      pedido({ id: 12, clinic_id: 4, clinic_name: "Vet Centro", status: "recusado" }),
      pedido({ id: 13, clinic_id: 5, clinic_name: "Vet Sul", status: "desfeito" }),
      pedido({ id: 14, clinic_id: 6, clinic_name: "Vet Norte", status: "cancelado" }),
      pedido({ id: 15, clinic_id: 7, clinic_name: "Vet Leste", status: "pendente" }),
      pedido({ id: 16, clinic_id: 8, clinic_name: "Vet da Mia", pet_id: 2, pet_name: "Mia" }),
      pedido({ id: 17, clinic_id: 9, clinic_name: "Vet Sem Pet", pet_id: null }),
    ]);
    await renderizar();

    const lista = within(acesso());
    expect(lista.getAllByRole("listitem")).toHaveLength(1);
    expect(lista.getByText("Clínica Bicho Bom")).toBeInTheDocument();
    expect(
      lista.getByText("Cada clínica desta lista vê no painel o seu nome, o cadastro e o histórico de saúde de Thor."),
    ).toBeInTheDocument();
    expect(lista.queryByText(/Vet/)).not.toBeInTheDocument();
    // O pedido pendente continua como aviso, com os botões de sempre.
    expect(screen.getByText("Solicitação de Vínculo Clínico")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Aprovar Vínculo/ })).toHaveLength(1);
  });

  it("sem clínica aprovada, a lista não aparece", async () => {
    petsService.listClinicLinkRequests.mockResolvedValue([pedido({ status: "desfeito" })]);
    await renderizar();
    expect(screen.queryByRole("region", { name: /Clínicas com acesso/ })).not.toBeInTheDocument();
  });

  it("a confirmação explica o que muda; manter não chama o servidor e devolve o foco", async () => {
    const user = userEvent.setup();
    petsService.listClinicLinkRequests.mockResolvedValue([pedido()]);
    await renderizar();

    await user.click(botao());
    const caixa = await screen.findByRole("alertdialog", { name: "Desfazer o vínculo com Clínica Bicho Bom?" });
    expect(caixa).toHaveTextContent(
      "A clínica deixa de ver o cadastro e o histórico do seu pet no painel, mas guarda os atendimentos que ela registrou.",
    );
    expect(caixa).toHaveTextContent(
      "Quem tiver o QR code, inclusive a clínica, continua vendo a página pública do pet (foto, nome, espécie e vacinas registradas) e os botões para falar com você, se houver telefone no seu perfil.",
    );
    expect(caixa).toHaveTextContent(
      "Para ter acesso de novo, a clínica precisa esperar 7 dias e enviar outro pedido. Você precisa aprovar.",
    );

    await user.click(within(caixa).getByRole("button", { name: "Manter vínculo" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(petsService.undoClinicLink).not.toHaveBeenCalled();
    expect(botao()).toHaveFocus();
  });

  it("só tira a clínica da lista depois da resposta do servidor", async () => {
    const user = userEvent.setup();
    let responder;
    petsService.undoClinicLink.mockReturnValue(new Promise((ok) => (responder = ok)));
    petsService.listClinicLinkRequests.mockResolvedValueOnce([pedido()]);
    petsService.listClinicLinkRequests.mockResolvedValue([pedido({ status: "desfeito" })]);
    await renderizar();

    await user.click(botao());
    const caixa = await screen.findByRole("alertdialog");
    await user.click(within(caixa).getByRole("button", { name: "Desfazer vínculo" }));

    expect(petsService.undoClinicLink).toHaveBeenCalledWith(10);
    expect(within(caixa).getByRole("button", { name: "Desfazendo..." })).toBeDisabled();
    expect(within(acesso()).getByText("Clínica Bicho Bom")).toBeInTheDocument();

    responder(pedido({ status: "desfeito" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(petsService.listClinicLinkRequests).toHaveBeenCalledTimes(2);
    expect(within(acesso()).queryByRole("listitem")).not.toBeInTheDocument();
    const aviso = within(acesso()).getByRole("status");
    expect(aviso).toHaveTextContent("Vínculo com Clínica Bicho Bom desfeito.");
    expect(aviso).toHaveFocus();
    expect(
      within(acesso()).getByText("Nenhuma clínica tem acesso ao cadastro e ao histórico de Thor no painel agora."),
    ).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith(
      "Vínculo com Clínica Bicho Bom desfeito",
      expect.objectContaining({ description: "A clínica não vê mais o cadastro nem o histórico de Thor no painel." }),
    );
  });

  it("409 avisa que já mudou e recarrega a lista", async () => {
    const user = userEvent.setup();
    petsService.undoClinicLink.mockRejectedValue(Object.assign(new Error("Este vínculo não está mais aprovado."), { status: 409 }));
    petsService.listClinicLinkRequests.mockResolvedValueOnce([pedido()]);
    petsService.listClinicLinkRequests.mockResolvedValue([pedido({ status: "desfeito" })]);
    await renderizar();

    await user.click(botao());
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Desfazer vínculo" }));

    await waitFor(() => expect(toast).toHaveBeenCalledWith("Este vínculo já tinha mudado. A lista foi atualizada."));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(petsService.listClinicLinkRequests).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("region", { name: /Clínicas com acesso/ })).not.toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it.each([
    ["falha do servidor", Object.assign(new Error("Erro interno"), { status: 500 })],
    ["servidor ainda sem a rota", Object.assign(new Error("Not Found"), { status: 404 })],
    ["sem internet", new Error("Failed to fetch")],
  ])("%s: a clínica continua na lista e a confirmação fica aberta", async (_caso, erro) => {
    const user = userEvent.setup();
    petsService.undoClinicLink.mockRejectedValue(erro);
    petsService.listClinicLinkRequests.mockResolvedValue([pedido()]);
    await renderizar();

    await user.click(botao());
    const caixa = await screen.findByRole("alertdialog");
    await user.click(within(caixa).getByRole("button", { name: "Desfazer vínculo" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Não foi possível desfazer o vínculo agora. Tente de novo em instantes."),
    );
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(within(caixa).getByRole("button", { name: "Desfazer vínculo" })).toBeEnabled();
    expect(within(acesso()).getByText("Clínica Bicho Bom")).toBeInTheDocument();
    expect(within(acesso()).queryByRole("status", { hidden: true })).not.toBeInTheDocument();
  });

  it("aprovar um pedido pendente leva a clínica para a lista de acesso", async () => {
    const user = userEvent.setup();
    petsService.listClinicLinkRequests.mockResolvedValue([pedido({ status: "pendente" })]);
    petsService.respondClinicLinkRequest.mockResolvedValue(pedido());
    await renderizar();
    expect(screen.queryByRole("region", { name: /Clínicas com acesso/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Aprovar Vínculo/ }));

    expect(await within(await screen.findByRole("region", { name: "Clínicas com acesso a Thor" })).findByText("Clínica Bicho Bom")).toBeInTheDocument();
    expect(petsService.respondClinicLinkRequest).toHaveBeenCalledWith(10, "aprovar");
    expect(screen.queryByText("Solicitação de Vínculo Clínico")).not.toBeInTheDocument();
  });

  it("a tela do tutor não tem campo para gravar dado de saúde na lista de acesso", async () => {
    petsService.listClinicLinkRequests.mockResolvedValue([pedido()]);
    await renderizar();
    expect(within(acesso()).queryByRole("textbox")).not.toBeInTheDocument();
    expect(within(acesso()).getAllByRole("button")).toHaveLength(1);
  });
});
