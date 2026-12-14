// Situação das vacinas, calculada só pelas datas registradas no pet.

// "2026-12-25" é um dia do calendário: sem a hora, o navegador leria como UTC
// e no Brasil mostraria o dia anterior.
export const parseDay = (iso) => new Date(String(iso).length === 10 ? `${iso}T00:00:00` : iso);

const getDaysUntil = (iso) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = parseDay(iso);
  d.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86400000);
};

export const getVaxStatus = (v) => {
  const days = getDaysUntil(v.dueDate);
  if (days < -30) return { status: "overdue", priority: "Crítica", days };
  if (days < 0) return { status: "overdue", priority: "Alta", days };
  if (days <= 14) return { status: "due-soon", priority: "Alta", days };
  if (days <= 45) return { status: "upcoming", priority: "Média", days };
  return { status: "ok", priority: "Baixa", days };
};

const ORDER = ["overdue", "due-soon", "upcoming", "ok"];

/** Vacinas da mais urgente para a mais tranquila. */
export const sortByUrgency = (vaccines) =>
  vaccines
    .map((v) => ({ v, ...getVaxStatus(v) }))
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.days - b.days);

const dias = (n) => `${n} ${n === 1 ? "dia" : "dias"}`;

/** Frase curta sobre a vacina mais urgente do pet. */
export const vaccineSummary = (vaccines) => {
  const [first] = sortByUrgency(vaccines);
  if (!first) return { status: "none", text: "Nenhuma anotada ainda" };
  const { status, days, v } = first;
  if (status === "overdue") return { status, text: `${v.name} atrasada há ${dias(Math.abs(days))}` };
  if (status === "ok") return { status, text: "Em dia" };
  return { status, text: days === 0 ? `${v.name} vence hoje` : `${v.name} vence em ${dias(days)}` };
};

export const needsAttention = (status) => status === "overdue" || status === "due-soon";
