import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MatchPet from "./MatchPet";
import { petsService } from "@/services/api";

vi.mock("@/services/api", () => ({ petsService: { listExplore: vi.fn() } }));

describe("MatchPet", () => {
  beforeEach(() => vi.resetAllMocks());

  it("mostra só os dados públicos e não oferece chat nem telefone", async () => {
    petsService.listExplore.mockResolvedValue([
      { id: 1, nome: "Thor", especie: "Cão", raca: "SRD", foto_url: null, tutor_cidade: "Recife, PE" },
      { id: 2, nome: "Mia", especie: "Gato", raca: null, foto_url: null, tutor_cidade: null },
    ]);
    const user = userEvent.setup();
    render(<MatchPet />);

    expect(await screen.findByText("Thor")).toBeInTheDocument();
    expect(screen.getByText("Recife, PE")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /chat|mensagem|curtir|whatsapp/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Gato" }));
    expect(screen.queryByText("Thor")).not.toBeInTheDocument();
    expect(screen.getByText("Mia")).toBeInTheDocument();
  });

  it("permite tentar de novo quando a lista falha", async () => {
    petsService.listExplore.mockRejectedValueOnce(new Error("falha")).mockResolvedValue([]);
    const user = userEvent.setup();
    render(<MatchPet />);

    await user.click(await screen.findByRole("button", { name: /Tentar de novo/i }));
    expect(await screen.findByText(/Ainda não há pets de outros tutores/i)).toBeInTheDocument();
  });
});
