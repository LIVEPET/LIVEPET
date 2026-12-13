import { beforeEach, describe, expect, it, vi } from "vitest";
import { petsService } from "@/services/api";
import { ALLERGY_RECORD_TYPE, EMERGENCY_CONTACT_NAME, loadPetExtras, savePetExtras } from "@/lib/petExtras";
import { toWhatsappNumber } from "@/lib/phone";

vi.mock("@/services/api", () => ({
  petsService: {
    addCareContact: vi.fn(),
    deleteCareContact: vi.fn(),
    addMedicalRecord: vi.fn(),
    deleteMedicalRecord: vi.fn(),
  },
}));

const pet = {
  care_contacts: [
    { id: 1, categoria: "emergency", nome: EMERGENCY_CONTACT_NAME, telefone: "(62) 91111-1111" },
    { id: 2, categoria: "emergency", nome: "Vizinha", telefone: "(62) 92222-2222" },
  ],
  medical_records: [
    { id: 3, tipo: ALLERGY_RECORD_TYPE, descricao: "Frango" },
    { id: 4, tipo: "Alergia", descricao: "Registrada no prontuário" },
  ],
};

beforeEach(() => vi.clearAllMocks());

describe("telefone de emergência e alergias do pet", () => {
  it("lê só o que a ficha gravou", () => {
    expect(loadPetExtras(pet)).toMatchObject({ phone: "(62) 91111-1111", allergies: "Frango" });
  });

  it("grava os dois campos de um pet novo", async () => {
    const failed = await savePetExtras(7, { phone: "(62) 93333-3333", allergies: "Pólen" });
    expect(failed).toEqual([]);
    expect(petsService.addCareContact).toHaveBeenCalledWith(7, expect.objectContaining({ telefone: "(62) 93333-3333" }));
    expect(petsService.addMedicalRecord).toHaveBeenCalledWith(7, { tipo: ALLERGY_RECORD_TYPE, descricao: "Pólen" });
  });

  it("não mexe no que não mudou", async () => {
    await savePetExtras(7, { phone: "62 91111-1111", allergies: "Frango" }, loadPetExtras(pet));
    Object.values(petsService).forEach((fn) => expect(fn).not.toHaveBeenCalled());
  });

  it("troca só os registros da ficha", async () => {
    await savePetExtras(7, { phone: "(62) 94444-4444", allergies: "" }, loadPetExtras(pet));
    expect(petsService.deleteCareContact.mock.calls).toEqual([[7, 1]]);
    expect(petsService.deleteMedicalRecord.mock.calls).toEqual([[7, 3]]);
    expect(petsService.addMedicalRecord).not.toHaveBeenCalled();
  });

  it("avisa o que não salvou e mantém o valor antigo", async () => {
    petsService.addCareContact.mockRejectedValueOnce(new Error("falha"));
    const failed = await savePetExtras(7, { phone: "(62) 94444-4444", allergies: "Frango" }, loadPetExtras(pet));
    expect(failed).toEqual(["o telefone de emergência"]);
    expect(petsService.deleteCareContact).not.toHaveBeenCalled();
  });
});

describe("número do WhatsApp", () => {
  it("acrescenta o 55 uma única vez", () => {
    expect(toWhatsappNumber("(62) 91234-5678")).toBe("5562912345678");
    expect(toWhatsappNumber("+55 62 91234-5678")).toBe("5562912345678");
    expect(toWhatsappNumber("(55) 91234-5678")).toBe("5555912345678");
    expect(toWhatsappNumber("")).toBe("");
  });
});
