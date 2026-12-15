import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import Pedigree from "./Pedigree";
import { priceFor } from "@/components/pedigree/officialData";
import { lineageService, petsService } from "@/services/api";
import { downloadRequestSheetPdf } from "@/components/pedigree/requestSheetPdf";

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
// O teste do arquivo em si fica em requestSheetPdf.test.js; aqui só o botão.
vi.mock("@/components/pedigree/requestSheetPdf", () => ({ downloadRequestSheetPdf: vi.fn() }));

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
    await abrir("Árvore");
    expect(screen.getByText("Zeus")).toBeInTheDocument();
    expect(screen.getByText("LP-1234ABCD")).toBeInTheDocument();
    expect(screen.getByText("LP-AB12CD34")).toBeInTheDocument();
    expect(screen.getByText("Aprovado")).toBeInTheDocument();
    expect(screen.queryByText(/CBKC-/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Histórico|Tarefas|Saúde/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Não é pedigree oficial/)).toBeInTheDocument();
  });

  it("leva ao cadastro pelo espaço vazio e salva sem alterar o vínculo aprovado", async () => {
    renderizar();
    await abrir("Árvore");
    await userEvent.click(screen.getByRole("button", { name: /Adicionar Mãe/ }));
    await userEvent.type(screen.getByLabelText("Nome da mãe"), "Luna");
    await userEvent.click(screen.getByRole("button", { name: "Salvar família" }));
    expect(lineageService.updateLineage).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ pai_nome: "Zeus", pai_registro: "CBKC-1234ABCD", mae_nome: "Luna", avo_pat_m_nome: "Apolo" }),
    );
    expect(petsService.update).not.toHaveBeenCalled();
  });

  it("abre a família em janela enxuta, sem apagar o que não é perguntado", async () => {
    renderizar();
    await abrir("Família");
    const janela = screen.getByRole("dialog", { name: "Pais do Thor" });
    expect(within(janela).queryByLabelText(/Nascimento|Títulos/)).not.toBeInTheDocument();
    await userEvent.click(within(janela).getByRole("button", { name: "Salvar família" }));
    const [, enviado] = lineageService.updateLineage.mock.calls[0];
    expect(enviado).not.toHaveProperty("registro");
    expect(enviado).not.toHaveProperty("pai_titulos");
    expect(enviado).toHaveProperty("avo_pat_m_nome", "Apolo");
  });

  it("os avós só aparecem quando pedidos", async () => {
    renderizar("/pedigree?petId=8");
    await abrir("Família");
    expect(screen.queryByLabelText("Avô paterno")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "+ Adicionar avós" }));
    expect(screen.getByLabelText("Avô paterno")).toBeInTheDocument();
  });

  it("pede autorização pelo código, sem mostrar dados do outro tutor", async () => {
    lineageService.searchByToken.mockResolvedValue({ id: 40, nome: "Luna", raca: "Golden", tutor_nome: "Pessoa Exemplo", tutor_cidade: "Cidade Exemplo" });
    lineageService.createRequest.mockResolvedValue({});
    renderizar();
    await abrir("Família");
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

  it("abre no pedido e monta a ficha sem salvar nada nem fingir validação", async () => {
    window.print = vi.fn();
    renderizar();
    expect(await screen.findByRole("tab", { name: /Certificado/ })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(screen.getByRole("button", { name: /Filhote de pais com pedigree/ }));
    await userEvent.click(screen.getByRole("button", { name: /^CBKC/ }));
    expect(screen.getByLabelText("Nome", { selector: "#ficha_nome" })).toHaveValue("Thor");
    expect(screen.getByLabelText("Registro", { selector: "#ficha_pai_registro" })).toHaveValue("LP-1234ABCD");
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));
    // Thor nasceu em 2023: a tabela da CBKC vai só até 180 dias.
    expect(screen.getByText("Valor não publicado: consulte o clube.")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Achar um Kennel Club/ })[0]).toHaveAttribute("href", "https://cbkc.org/clubes");
    expect(screen.getByRole("list", { name: "Andamento" })).toHaveTextContent("O envio automático ainda não existe");
    await userEvent.click(screen.getByRole("button", { name: "Imprimir ficha" }));
    expect(window.print).toHaveBeenCalled();
    expect(screen.getByTestId("ficha-impressa")).toHaveTextContent("não é um pedigree nem um certificado");
    expect(lineageService.updateLineage).not.toHaveBeenCalled();
    expect(petsService.update).not.toHaveBeenCalled();
  });

  it("baixa o PDF da ficha com o mesmo conteúdo da ficha impressa, sem salvar nada", async () => {
    renderizar();
    await userEvent.click(await screen.findByRole("button", { name: /Filhote de pais com pedigree/ }));
    await userEvent.click(screen.getByRole("button", { name: /^CBKC/ }));
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));
    await userEvent.click(screen.getByRole("button", { name: "Baixar PDF" }));

    await waitFor(() => expect(downloadRequestSheetPdf).toHaveBeenCalledTimes(1));
    const [ficha, nome] = downloadRequestSheetPdf.mock.calls[0];
    expect(nome).toBe("Thor");
    expect(ficha.situation).toMatch(/Filhote de pais com pedigree/);
    expect(ficha.entity.name).toMatch(/^CBKC/);
    expect(ficha.groups.map(([titulo]) => titulo)).toEqual(["Animal", "Pai", "Mãe"]);

    // Tudo o que vai para o PDF está escrito na ficha impressa.
    const impressa = screen.getByTestId("ficha-impressa");
    expect(impressa).toHaveTextContent("não é um pedigree nem um certificado");
    expect(impressa).toHaveTextContent(ficha.situation);
    expect(impressa).toHaveTextContent(ficha.entity.name);
    for (const [titulo, linhas] of ficha.groups) {
      expect(impressa).toHaveTextContent(titulo);
      for (const [rotulo, valor] of linhas) {
        expect(impressa).toHaveTextContent(rotulo);
        if (valor) expect(impressa).toHaveTextContent(valor);
      }
    }
    expect(lineageService.updateLineage).not.toHaveBeenCalled();
    expect(petsService.update).not.toHaveBeenCalled();
  });

  it("guarda o número de um pedigree que já existe, mexendo só no registro", async () => {
    renderizar("/pedigree?petId=8");
    await userEvent.click(await screen.findByRole("button", { name: "Já tenho" }));
    await userEvent.click(screen.getByRole("button", { name: "Informar o número" }));
    const janela = screen.getByRole("dialog", { name: "Já tem registro?" });
    await userEvent.type(within(janela).getByLabelText("Número do registro"), "12345");
    await userEvent.click(within(janela).getByRole("button", { name: "Salvar" }));
    expect(lineageService.updateLineage).toHaveBeenCalledWith(8, { registro: "Clube do Gato 12345" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("preço pela idade", () => {
  const hoje = new Date(2026, 11, 14);
  const valores = (orgao, nascimento) => priceFor(orgao, "ninhada", nascimento, hoje).rows.map(([, valor]) => valor);

  it("segue as faixas publicadas", () => {
    expect(valores("cbkc", "2026-09-15")).toEqual(["R$ 70,00", "R$ 140,00"]); // 90 dias
    expect(valores("cbkc", "2026-09-14")).toEqual(["R$ 81,00", "R$ 162,00"]); // 91 dias
    expect(valores("cbkc", "2026-06-16")).toEqual([]); // 181 dias
    expect(valores("sobraci", "2026-05-18")).toEqual(["R$ 70,00"]); // 210 dias
    expect(valores("sobraci", "2026-05-17")).toEqual(["R$ 79,00"]); // 211 dias
    expect(valores("cgrm", "2026-09-14")).toEqual(["R$ 30,00"]); // 3 meses no dia
    expect(valores("cgrm", "2026-09-13")).toEqual(["R$ 45,00"]);
    expect(valores("cbg", "2026-08-15")).toEqual(["R$ 42,00"]); // ainda não completou 4 meses
    expect(valores("cbg", "2026-08-14")).toEqual(["R$ 84,00"]);
    expect(valores("cbkc", "")).toEqual([]);
  });
});
