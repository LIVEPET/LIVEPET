import { petsService } from "@/services/api";

// Telefone de emergência e alergias usam o que o banco já tem:
// um contato de emergência e um registro de prontuário, com nomes próprios da ficha.
export const EMERGENCY_CONTACT_NAME = "Contato de emergência do tutor";
export const ALLERGY_RECORD_TYPE = "Alergia / cuidado";

const digits = (value) => String(value ?? "").replace(/\D/g, "");
const newest = (items) => [...items].sort((a, b) => b.id - a.id)[0];

export const loadPetExtras = (pet) => {
  const contacts = (pet?.care_contacts || []).filter(
    (c) => c.categoria === "emergency" && c.nome === EMERGENCY_CONTACT_NAME,
  );
  const records = (pet?.medical_records || []).filter((r) => r.tipo === ALLERGY_RECORD_TYPE);
  return {
    contacts,
    records,
    phone: newest(contacts)?.telefone || "",
    allergies: newest(records)?.descricao || "",
  };
};

// Grava o novo valor antes de apagar o antigo. Devolve o que não foi possível salvar.
export const savePetExtras = async (petId, { phone, allergies }, saved = loadPetExtras()) => {
  const failed = [];

  if (digits(phone) !== digits(saved.phone)) {
    try {
      await petsService.addCareContact(petId, {
        nome: EMERGENCY_CONTACT_NAME,
        funcao: "Tutor",
        categoria: "emergency",
        telefone: phone,
      });
      for (const contact of saved.contacts) {
        await petsService.deleteCareContact(petId, contact.id);
      }
    } catch {
      failed.push("o telefone de emergência");
    }
  }

  const text = allergies.trim();
  if (text !== saved.allergies.trim()) {
    try {
      if (text) {
        await petsService.addMedicalRecord(petId, { tipo: ALLERGY_RECORD_TYPE, descricao: text });
      }
      for (const record of saved.records) {
        await petsService.deleteMedicalRecord(petId, record.id);
      }
    } catch {
      failed.push("as alergias");
    }
  }

  return failed;
};
