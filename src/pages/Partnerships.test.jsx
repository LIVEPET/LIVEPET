import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import Partnerships from "./Partnerships";
import { clinicService } from "@/services/api";

vi.mock("@/services/api", () => ({
  clinicService: { listPublicClinics: vi.fn(), getCurrentClinic: vi.fn(() => null) },
}));

const show = () =>
  render(
    <MemoryRouter>
      <Partnerships />
    </MemoryRouter>,
  );

describe("Parcerias", () => {
  beforeEach(() => {
    clinicService.listPublicClinics.mockResolvedValue([
      { id: 1, nome: "Clínica Real", whatsapp: "62999990000" },
    ]);
  });

  it("mostra o convite e só dois exemplos identificados como exemplo", () => {
    show();
    expect(screen.getByRole("link", { name: /quero ser parceiro/i })).toHaveAttribute("href", "/clinica/entrar");
    expect(screen.getAllByRole("article")).toHaveLength(2);
    expect(screen.getByText(/nomes e situações são ilustrativos/i)).toBeInTheDocument();
  });

  it("deixa as clínicas cadastradas recolhidas até o tutor pedir", async () => {
    show();
    const toggle = await screen.findByRole("button", { name: /clínicas cadastradas \(1\)/i });
    expect(screen.queryByText("Clínica Real")).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(screen.getByText("Clínica Real")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /whatsapp/i }).getAttribute("href")).toContain("wa.me/5562999990000");
  });
});
