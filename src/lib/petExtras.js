import { petsService } from "@/services/api";

// Telefone de emergência usa o que o banco já tem: um contato com nome próprio da ficha.
// Alergias e cuidados médicos não entram aqui: só o veterinário registra.
export const EMERGENCY_CONTACT_NAME = "Contato de emergência do tutor";

const digits = (value) => String(value ?? "").replace(/\D/g, "");
const newest = (items) => [...items].sort((a, b) => b.id - a.id)[0];

export const loadPetExtras = (pet) => {
  const contacts = (pet?.care_contacts || []).filter(
    (c) => c.categoria === "emergency" && c.nome === EMERGENCY_CONTACT_NAME,
  );
  return { contacts, phone: newest(contacts)?.telefone || "" };
};

// Grava o novo valor antes de apagar o antigo. Devolve o que não foi possível salvar.
export const savePetExtras = async (petId, { phone }, saved = loadPetExtras()) => {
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

  return failed;
};
