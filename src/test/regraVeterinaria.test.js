import { describe, expect, it } from "vitest";
import { petsService } from "@/services/api";

/**
 * REGRA DO LIVEPET: informação veterinária (vacina, consulta, exame, medicação,
 * alergia, laudo) só é registrada pelo veterinário, na área da clínica.
 * Nas telas do tutor há apenas consulta e lembretes: nenhum formulário, campo
 * livre ou botão que grave esses dados. Se este teste falhar, não ajuste o teste:
 * leve a mudança para a área da clínica.
 */
const arquivos = import.meta.glob("/src/**/*.{js,jsx}", { query: "?raw", import: "default", eager: true });
const doTutor = Object.entries(arquivos).filter(
  ([caminho]) => !/\/Clinic|\/clinic|\/test\/|\.test\./.test(caminho),
);

const PROIBIDO = [
  /\b(add|create|update|delete|remove)(Vaccine|MedicalRecord)\(/,
  /Marcar como aplicada/,
  /Aplicar vacina|Registrar vacina|Anote as vacinas/i,
  /id="pet-alergias"/,
];

describe("regra veterinária nas telas do tutor", () => {
  it("o tutor não tem como gravar vacina nem prontuário", () => {
    for (const nome of ["addVaccine", "addMedicalRecord", "deleteVaccine", "deleteMedicalRecord"]) {
      expect(petsService[nome], nome).toBeUndefined();
    }
  });

  it("nenhuma tela do tutor oferece esse registro", () => {
    expect(doTutor.length).toBeGreaterThan(30);
    const achados = doTutor.flatMap(([caminho, texto]) =>
      PROIBIDO.filter((regra) => regra.test(texto)).map((regra) => `${caminho}: ${regra}`),
    );
    expect(achados).toEqual([]);
  });
});
