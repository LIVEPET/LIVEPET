// Códigos do próprio LivePet. O servidor ainda grava o prefixo antigo "CBKC-" nos
// vínculos; na tela mostramos "LP-" para ninguém confundir com registro oficial.
const OLD_CODE = /^CBKC-([0-9A-F]{8})$/i;

export const petCode = (pet) =>
  pet?.token_publico ? `LP-${pet.token_publico.slice(0, 8).toUpperCase()}` : "";

// linked: o valor veio de um vínculo entre pets do LivePet.
export const showRegistry = (value, linked = false) => {
  const match = OLD_CODE.exec(value || "");
  if (!match) return value || "";
  // Sem vínculo, só trocamos quando há letra (código do app, não número de registro).
  return linked || /[A-F]/i.test(match[1]) ? `LP-${match[1].toUpperCase()}` : value;
};

// O que o servidor entende na busca é o código sem o "LP-".
export const searchCode = (typed) => typed.trim().replace(/^LP-/i, "");

export const isCat = (pet) => /gat|felin/i.test(pet?.especie || "");

export const SIDE_LABEL = { pai: "Pai", mae: "Mãe" };

// linked: o outro tutor aprovou. pending: pedido enviado. typed: o próprio tutor escreveu.
export const sideStatus = (lineage, side, petId, sent) => {
  if (lineage?.[`${side}_pet_id`]) return "linked";
  if (sent.some((r) => r.filhote_pet_id === petId && r.tipo_vinculo === side && r.status === "pendente")) {
    return "pending";
  }
  return lineage?.[`${side}_nome`] ? "typed" : null;
};

export const firstName = (name) => (name || "").trim().split(/\s+/)[0] || "";
