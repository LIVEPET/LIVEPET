// Situação e histórico do pet, montados só com o que foi registrado. Nada é preenchido por conta.
import { latestPerVaccine } from "@/components/pets/vaccineStatus";
import { calcularStatus } from "@/lib/vacinas";

// Os atendimentos concluídos pela clínica chegam como "Consulta - Nome da clínica".
const CLINIC_PREFIX = "Consulta - ";

// Textos que o sistema preenche sozinho e não identificam ninguém.
const GENERIC_VETS = ["Clínica Veterinária", "Clínica Veterinária Parceira"];

export const vetName = (name) => {
  const clean = (name || "").trim();
  return GENERIC_VETS.includes(clean) ? "" : clean;
};

/** Dia local de um registro. Data e hora sem fuso vêm do servidor em UTC. */
export const recordDay = (iso) => {
  if (!iso) return "";
  const text = String(iso);
  if (text.length === 10) return text;
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(text);
  return new Date(hasZone ? text : `${text}Z`).toLocaleDateString("sv-SE");
};

export const clinicOf = (record) =>
  record.tipo?.startsWith(CLINIC_PREFIX) ? record.tipo.slice(CLINIC_PREFIX.length).trim() : "";

const isAllergy = (record) => /alergia/i.test(record.tipo || "");

const kindOf = (record) => {
  if (clinicOf(record)) return "consulta";
  const tipo = (record.tipo || "").toLowerCase();
  if (tipo.includes("alergia")) return "alergia";
  if (tipo.includes("exame")) return "exame";
  if (tipo.includes("medica")) return "medicacao";
  if (tipo.includes("cirúrg") || tipo.includes("procedimento") || tipo.includes("limpeza")) return "procedimento";
  return "consulta";
};

/** Vacinas e prontuário numa lista só, do mais novo para o mais antigo. */
export const buildHistory = (pet) => {
  const vaccines = (pet.vaccines || []).map((v) => ({
    key: `v${v.id}`,
    day: v.data_aplicacao,
    kind: "vacina",
    title: `Vacina ${v.nome}`,
    source: vetName(v.veterinario),
    lines: [v.lote && `Lote ${v.lote}`, v.proxima_dose && `Reforço marcado para ${toBR(v.proxima_dose)}`].filter(Boolean),
  }));
  const records = (pet.medical_records || []).map((r) => {
    const clinic = clinicOf(r);
    return {
      key: `r${r.id}`,
      day: recordDay(r.data_registro),
      kind: kindOf(r),
      title: clinic ? "Consulta" : r.tipo,
      source: clinic || "Anotado pelo tutor",
      fromClinic: Boolean(clinic),
      lines: [
        ...String(r.descricao || "").split("\n").filter(Boolean),
        ...(r.peso_registrado && !/peso/i.test(r.descricao || "") ? [`Peso: ${r.peso_registrado} kg`] : []),
      ],
    };
  });
  return [...vaccines, ...records].sort((a, b) => b.day.localeCompare(a.day));
};

export const toBR = (day) => (day ? day.split("-").reverse().join("/") : "");

export const vaccineSituation = (vaccines = [], today = new Date()) => {
  const latest = latestPerVaccine(vaccines);
  const dated = latest
    .filter((v) => v.proxima_dose && v.proxima_dose !== v.data_aplicacao)
    .map((v) => ({ name: v.nome, date: v.proxima_dose, ...calcularStatus(v.proxima_dose, today) }))
    .sort((a, b) => a.dias - b.dias);
  return {
    total: latest.length,
    overdue: dated.filter((v) => v.tipo === "atrasada"),
    next: dated.find((v) => v.tipo !== "atrasada") ?? null,
  };
};

const newestFirst = (a, b) => String(b.data_registro).localeCompare(String(a.data_registro));

export const healthFacts = (pet) => {
  const records = [...(pet.medical_records || [])].sort(newestFirst);
  const visit = records.find((r) => clinicOf(r) || /consulta/i.test(r.tipo || ""));
  const weighed = records.find((r) => Number(r.peso_registrado) > 0);
  return {
    allergies: records.filter(isAllergy).map((r) => r.descricao || r.tipo),
    visit: visit ? { day: recordDay(visit.data_registro), source: clinicOf(visit) || "Anotada pelo tutor" } : null,
    weight: Number(pet.peso) > 0 ? { value: pet.peso, day: "" } : weighed ? { value: weighed.peso_registrado, day: recordDay(weighed.data_registro) } : null,
  };
};
