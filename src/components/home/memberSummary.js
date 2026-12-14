import { calcularStatus } from "@/lib/vacinas";
import { hasLineage } from "@/lib/petBadges";

/** Avisa a partir deste prazo, o mesmo usado na carteira da clínica. */
export const DIAS_DE_AVISO = 15;

/**
 * Vacinas atrasadas ou perto de vencer. Só conta a dose mais recente de cada
 * vacina: um reforço já aplicado encerra o aviso da dose anterior.
 */
export const vaccineAlerts = (pets, hoje = new Date()) =>
  pets
    .flatMap((pet) => {
      const ultimas = new Map();
      for (const dose of pet.vaccines ?? []) {
        const chave = String(dose.nome ?? "").trim().toLowerCase();
        const atual = ultimas.get(chave);
        if (!atual || String(dose.data_aplicacao) >= String(atual.data_aplicacao)) {
          ultimas.set(chave, dose);
        }
      }
      return [...ultimas.values()]
        .filter((dose) => dose.proxima_dose)
        .map((dose) => ({
          petId: pet.id,
          petNome: pet.nome,
          vacina: dose.nome,
          dias: calcularStatus(dose.proxima_dose, hoje).dias,
        }))
        .filter((aviso) => aviso.dias <= DIAS_DE_AVISO);
    })
    .sort((a, b) => a.dias - b.dias);

/** Os três números do tutor, sempre tirados dos pets dele. */
export const memberTotals = (pets) => ({
  pets: pets.length,
  vacinas: pets.reduce((total, pet) => total + (pet.vaccines?.length ?? 0), 0),
  linhagens: pets.filter(hasLineage).length,
});
