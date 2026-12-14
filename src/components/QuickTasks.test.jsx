import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import QuickTasks from "./QuickTasks";

describe("<QuickTasks />", () => {
  it("leva cada tarefa à tela certa", () => {
    render(
      <MemoryRouter>
        <QuickTasks />
      </MemoryRouter>,
    );

    const destinos = [
      [/Cadastrar meu pet/, "/pets/novo"],
      [/Cuidar das vacinas/, "/saude"],
      [/Montar o pedigree/, "/pedigree"],
      [/Fazer o Cartão Animal/, "/cartao"],
      [/Achar uma clínica/, "/parcerias"],
    ];

    for (const [nome, rota] of destinos) {
      expect(screen.getByRole("link", { name: nome })).toHaveAttribute("href", rota);
    }
    expect(screen.queryByRole("link", { name: /Adotar um pet/ })).toBeNull();
  });
});
